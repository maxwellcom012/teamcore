// Sequence metrics — derived only from what was actually tagged.
//
// Missing data is reported as null / missingSpatialData, never as zero.
// Shot volume goes through the shared shot-resolution layer, so a scored
// attempt stays ONE shot with result = goal (never 1 shot + 1 goal).

import {
  buildEventContext,
  type ContextEvent,
} from "@/lib/football-context";
import {
  isGoalEvent,
  isShotOnTarget,
  isFailureOutcome,
  isSuccessOutcome,
} from "@/lib/matches/outcome-classification";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import {
  segmentsFromPeriods,
  type PeriodOrientationConfig,
  type PitchThird,
  type Point,
} from "@/lib/pitch-orientation";
import { isOwnOnBallAction, isPassType } from "./sequence-semantics";
import type {
  PitchChannel,
  SequenceInputEvent,
  SequenceMetrics,
} from "./sequence-types";

const THIRD_INDEX: Record<PitchThird, number> = { defensive: 0, middle: 1, attacking: 2 };

export function channelOf(p: Point): PitchChannel {
  if (p.x < 100 / 3) return "left";
  if (p.x < (2 * 100) / 3) return "central";
  return "right";
}

function toContext(e: SequenceInputEvent): ContextEvent {
  return {
    id: e.id,
    segmentId: e.period,
    x_start: e.x_start ?? null,
    y_start: e.y_start ?? null,
    x_end: e.x_end ?? null,
    y_end: e.y_end ?? null,
    ...(e.event_type !== undefined ? { event_type: e.event_type } : {}),
    ...(e.outcome != null ? { outcome: e.outcome } : {}),
    player_id: e.player_id ?? null,
    match_id: e.match_id ?? null,
    side: e.side ?? null,
    parent_event_id: e.parent_event_id ?? null,
    ...(e.minute != null ? { minute: e.minute } : {}),
    ...(e.second != null ? { second: e.second } : {}),
  };
}

const clockOf = (e: SequenceInputEvent) => (e.minute ?? 0) * 60 + (e.second ?? 0);

export function calculateSequenceMetrics(
  events: readonly SequenceInputEvent[],
  orientation: PeriodOrientationConfig,
): SequenceMetrics {
  const segments = segmentsFromPeriods(orientation);
  const contexts = events.map((e) => buildEventContext(toContext(e), segments));

  let passes = 0;
  let completedPasses = 0;
  let unsuccessfulPasses = 0;
  let dribbles = 0;
  let progressiveActions = 0;
  let onBallActions = 0;
  let missingSpatialData = false;

  const points: Point[] = [];
  let finalThirdEntry = false;
  let boxEntry = false;
  let entryChannel: PitchChannel | null = null;
  let finalThirdChannel: PitchChannel | null = null;
  let actionsToFinalThird: number | null = null;

  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    const ctx = contexts[i]!;
    if (isPassType(e)) {
      passes++;
      if (isSuccessOutcome(e)) completedPasses++;
      else if (isFailureOutcome(e)) unsuccessfulPasses++;
    }
    if (e.event_type === "dribble") dribbles++;
    if (isOwnOnBallAction(e)) onBallActions++;
    if (ctx.isProgressive) progressiveActions++;
    if (ctx.start) points.push(ctx.start);
    if (ctx.end) points.push(ctx.end);
    if (!ctx.start) missingSpatialData = true;
    if (ctx.enteredFinalThird || (ctx.startThird !== "attacking" && ctx.endThird === "attacking")) {
      if (!finalThirdEntry) {
        // Actions used to get there = own on-ball actions counted so far,
        // including the entering action itself.
        actionsToFinalThird = onBallActions > 0 ? onBallActions : 1;
        if (ctx.end) finalThirdChannel = channelOf(ctx.end);
        else if (ctx.start) finalThirdChannel = channelOf(ctx.start);
      }
      finalThirdEntry = true;
    }
    if (ctx.enteredPenaltyArea || (!ctx.inOpponentBoxStart && ctx.inOpponentBoxEnd)) {
      boxEntry = true;
      if (!entryChannel && ctx.end) entryChannel = channelOf(ctx.end);
    }
  }

  const hasSpatial = points.length > 0;
  const startPoint = points[0] ?? null;
  const endPoint = hasSpatial ? (points[points.length - 1] ?? null) : null;
  const startThird = contexts.find((c) => c.startThird)?.startThird ?? null;
  const endThird = (() => {
    for (let i = contexts.length - 1; i >= 0; i--) {
      const c = contexts[i]!;
      if (c.endThird) return c.endThird;
      if (c.startThird) return c.startThird;
    }
    return null;
  })();

  const thirdsEntered = (() => {
    if (!hasSpatial) return null;
    let crossings = 0;
    let best: number | null = null;
    for (const p of points) {
      const idx = THIRD_INDEX[
        p.y < 100 / 3 ? "defensive" : p.y < (2 * 100) / 3 ? "middle" : "attacking"
      ];
      if (best === null) best = idx;
      else if (idx > best) {
        crossings += idx - best;
        best = idx;
      }
    }
    return crossings;
  })();

  // Spatial progression — coordinates only, no clock involved. In the oriented
  // frame the attacking direction is +y, so forward progress is a y gain.
  const maxAttackingProgress = hasSpatial
    ? points.reduce((best, p) => (p.y > best ? p.y : best), points[0]!.y)
    : null;
  const progressionDistance =
    hasSpatial && startPoint && maxAttackingProgress !== null
      ? Math.max(0, maxAttackingProgress - startPoint.y)
      : null;
  const verticality = (() => {
    if (points.length < 2) return null;
    let forward = 0;
    let travelled = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!;
      const b = points[i]!;
      const dy = b.y - a.y;
      const dx = b.x - a.x;
      travelled += Math.sqrt(dx * dx + dy * dy);
      if (dy > 0) forward += dy;
    }
    if (travelled <= 0) return null;
    return Math.min(1, forward / travelled);
  })();

  // Shot volume through the canonical resolver — a goal is a shot RESULT.
  const resolvedShots = resolveShotAttempts(
    events.map((e) => ({
      id: e.id,
      match_id: e.match_id ?? null,
      player_id: e.player_id ?? null,
      side: e.side ?? null,
      minute: e.minute ?? null,
      second: e.second ?? null,
      parent_event_id: e.parent_event_id ?? null,
      event_type: e.event_type,
      outcome: e.outcome ?? null,
    })),
  );
  const shots = resolvedShots.length;
  const goals = resolvedShots.filter(isGoalEvent).length;
  const shotsOnTarget = resolvedShots.filter((s) => isShotOnTarget(s) || isGoalEvent(s)).length;

  // Timing: only trusted when the tagged clock actually varies across events.
  const clocks = events.map(clockOf);
  const distinctClocks = new Set(clocks).size;
  const timingReliable = events.length >= 2 && distinctClocks >= Math.max(2, Math.ceil(events.length / 2));
  const first = clocks[0];
  const last = clocks[clocks.length - 1];
  const durationSeconds =
    timingReliable && first != null && last != null && last >= first ? last - first : null;

  return {
    totalEvents: events.length,
    onBallActions,
    passes,
    completedPasses,
    unsuccessfulPasses,
    undecidedPasses: passes - completedPasses - unsuccessfulPasses,
    dribbles,
    progressiveActions,
    thirdsEntered,
    finalThirdEntry: hasSpatial ? finalThirdEntry : null,
    boxEntry: hasSpatial ? boxEntry : null,
    entryChannel,
    finalThirdChannel: hasSpatial ? finalThirdChannel : null,
    maxAttackingProgress,
    progressionDistance,
    verticality,
    actionsToFinalThird: hasSpatial && finalThirdEntry ? actionsToFinalThird : null,
    shots,
    shotsOnTarget,
    goals,
    startThird,
    endThird,
    startPoint,
    endPoint,
    missingSpatialData,
    durationSeconds,
    timingReliable,
  };
}
