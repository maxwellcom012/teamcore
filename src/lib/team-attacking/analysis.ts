// Team Attacking Analysis — Phase 8.5.
//
// Pure aggregation over (a) the events the Team Statistics engine already
// filtered (played matches) and oriented (we always attack towards +x), and
// (b) sequences the shared Sequence Engine already reconstructed. Nothing is
// reconstructed or re-defined here:
//   * shot identity (a goal tagged beside its shot is ONE shot) → shot-resolution
//   * result meaning (on target / blocked / goal)               → outcome-classification
//   * xG                                                        → analytics/xg
//   * thirds, penalty area, channels, zones                     → shared geometry
//
// Three families of numbers are kept apart and labelled apart in the UI:
//   VOLUME      — how much we did (shots, touches in the box, crosses…).
//   EFFICIENCY  — quality per action (xG per shot, completion).
//   CONVERSION  — how often an action produced the next thing (sequence → shot,
//                 shot → goal).
//
// Honesty rules:
//   * A final-third entry is progression, never a chance.
//   * No assist or causal chain is inferred; only tagged relationships and the
//     sequence membership the engine already resolved are used.
//   * Unmeasurable things are null and counted, never estimated.

import {
  isPassEvent,
  ratioTotals,
  type RatioTotals,
} from "@/lib/matches/action-taxonomy";
import {
  isGoalEvent,
  isShotAttempt,
  isShotBlocked,
  isShotOnTarget,
  isSuccessOutcome,
} from "@/lib/matches/outcome-classification";
import { isProgressiveCarry } from "@/lib/player-analysis/core/metrics";
import { shotsWithXG, type XgEvent } from "@/lib/analytics/xg";
import { readGoalPlacement, type GoalPlacement } from "@/lib/matches/goal-placement";
import { inPenaltyBox, touchInBox } from "@/components/matches/maps/map-engine/pitch-geometry";
import {
  CHANNELS,
  channelOfY,
  type ChannelKey,
} from "@/components/matches/maps/map-engine/channels";
import { zoneOf, ZONE_COUNT, zoneLabel } from "@/lib/team-passing/zones";
import type { MatchSequence } from "@/lib/sequences";

export interface AttackEvent {
  id: string;
  match_id: string;
  event_type: string;
  outcome: string;
  side: string;
  player_id: string | null;
  related_player_id?: string | null;
  possession_id?: string | null;
  minute?: number | null;
  second?: number | null;
  parent_event_id?: string | null;
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  tags?: string[] | null;
  metadata?: unknown;
}

export interface ShotPoint {
  id: string;
  matchId: string;
  playerId: string | null;
  x: number;
  y: number;
  xg: number | null;
  goal: boolean;
  onTarget: boolean;
  blocked: boolean;
}

export interface GoalFaceShot {
  id: string;
  /** Exactly as tagged; null when no placement was recorded. */
  placement: GoalPlacement | null;
  goal: boolean;
  onTarget: boolean;
  blocked: boolean;
  xg: number | null;
}

export interface ShotVolume {
  attempts: number;
  onTarget: number;
  blocked: number;
  goals: number;
  withLocation: number;
  withoutLocation: number;
}

export interface XgReport {
  /** Shots the model could value (a location, or a penalty). */
  valued: number;
  unvalued: number;
  total: number;
  /** Penalty xG inside `total` — fixed model value per penalty. */
  penalty: number;
  /** Non-penalty xG (npxG) = total − penalty. */
  nonPenalty: number;
  penaltyAttempts: number;
  penaltyGoals: number;
  perShot: number | null;
  goals: number;
  /** Goals − xG. Never expressed as a ratio. */
  goalsMinusXg: number | null;
  /** Distribution of per-shot xG, low → high. */
  buckets: { key: string; label: string; count: number }[];
  /** Share (0-100) of valued shots whose xG came from location alone. */
  locationOnlyShare: number | null;
}


export interface ShotZoneCell {
  zone: number;
  label: string;
  shots: number;
  goals: number;
  xg: number | null;
}

export interface ShotChannelRow {
  channel: ChannelKey;
  label: string;
  color: string;
  shots: number;
  goals: number;
  xg: number | null;
}

export interface CarryReport {
  totals: RatioTotals;
  /** Completed carries that gained ground towards goal — needs both ends. */
  progressive: number;
  measurable: number;
  unmeasurable: number;
  /** Every dribble with both ends tagged, drawn exactly as recorded. */
  paths: CarryPath[];
}

export interface CarryPath {
  id: string;
  playerId: string | null;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  completed: boolean;
  progressive: boolean;
  /** Completed carry that started outside the box and ended inside it. */
  boxEntry: boolean;
}

export interface CreationRow {
  type: string;
  label: string;
  totals: RatioTotals;
  /** Attempts whose start point falls in the final third. */
  fromFinalThird: number;
}

export interface AttackingTrendRow {
  matchId: string;
  shots: number;
  shotsOnTarget: number;
  goals: number;
  xg: number | null;
  /** Average tagged shot quality in the match: xG over valued shots. */
  xgPerShot: number | null;
  boxTouches: number;
  /** Tagged chance-creation attempts (key passes, through balls, crosses). */
  creationAttempts: number;
}

export interface AttackingCoverage {
  ownEvents: number;
  shotsWithLocation: number;
  shotsWithoutLocation: number;
  boxTouchesMeasurable: number;
  actionsWithoutStart: number;
}

export interface TeamAttackingAnalysis {
  matches: number;
  shots: ShotVolume;
  shotPoints: ShotPoint[];
  goalFace: GoalFaceShot[];
  shotZones: ShotZoneCell[];
  shotChannels: ShotChannelRow[];
  xg: XgReport;
  /** Ball actions whose touch point is inside the penalty area. */
  boxTouches: number;
  carries: CarryReport;
  creation: CreationRow[];
  trends: AttackingTrendRow[];
  coverage: AttackingCoverage;
  /** Newer tagged events, counted exactly as tagged, outside every existing total. */
  extraEvents: { type: string; label: string; totals: RatioTotals }[];
  /** Shot → goal conversion, 0-100, over canonical attempts. */
  shotConversion: number | null;
  /** Shots on target as a share of attempts, 0-100. */
  onTargetShare: number | null;
}

/** Forward gain (normalized units) before a carry counts as progressive. */
/** @deprecated legacy 5-unit threshold; carries use isProgressiveCarry. */
export const CARRY_PROGRESSIVE_GAIN = 5;

const XG_BUCKETS: readonly { key: string; label: string; max: number }[] = [
  { key: "b1", label: "Under 0.05", max: 0.05 },
  { key: "b2", label: "0.05 – 0.10", max: 0.1 },
  { key: "b3", label: "0.10 – 0.20", max: 0.2 },
  { key: "b4", label: "0.20 – 0.35", max: 0.35 },
  { key: "b5", label: "0.35 and above", max: Infinity },
];

const CREATION_TYPES: readonly { type: string; label: string }[] = [
  { type: "pass_key", label: "Key passes" },
  { type: "through_ball", label: "Through balls" },
  { type: "cross", label: "Crosses" },
];

const FINAL_THIRD_X = 200 / 3;

const isOwn = (e: AttackEvent) => e.side !== "opponent";
const round2 = (v: number) => Math.round(v * 100) / 100;

function safeShare(part: number, whole: number): number | null {
  return whole > 0 ? round2((part * 100) / whole) : null;
}

/**
 * Shot map, zones, channels and xG over CANONICAL shot attempts. A scored shot
 * stays exactly one attempt, so volume and conversion never double count.
 */
export function analyseTeamAttacking(
  events: readonly AttackEvent[],
  matches: number,
): TeamAttackingAnalysis {
  const own = events.filter(isOwn);

  // ---------- shots (canonical, xG-valued) ----------
  const shotRows = own.filter((e) => isShotAttempt(e) || isGoalEvent(e));
  const shots = shotsWithXG(shotRows as unknown as XgEvent[]);

  const points: ShotPoint[] = [];
  const zoneAcc = new Map<number, { shots: number; goals: number; xg: number; valued: number }>();
  const channelAcc = new Map<ChannelKey, { shots: number; goals: number; xg: number; valued: number }>();
  const buckets = new Map<string, number>(XG_BUCKETS.map((b) => [b.key, 0]));

  let onTarget = 0;
  let blocked = 0;
  let goals = 0;
  let withLocation = 0;
  let valued = 0;
  let totalXg = 0;
  let locationOnly = 0;

  let penaltyXg = 0;
  let penaltyAttempts = 0;
  let penaltyGoals = 0;

  const goalFaceShots: GoalFaceShot[] = [];
  for (const { event, xg } of shots) {
    const e = event as unknown as AttackEvent;
    const goal = isGoalEvent(e);
    if (goal) goals++;

    if (isShotOnTarget(e)) onTarget++;
    if (isShotBlocked(e)) blocked++;

    if (xg.xg != null) {
      valued++;
      totalXg += xg.xg;
      if (xg.isPenalty) {
        penaltyAttempts++;
        penaltyXg += xg.xg;
        if (goal) penaltyGoals++;
      }
      if (xg.completeness === "location_only") locationOnly++;
      const bucket = XG_BUCKETS.find((b) => xg.xg! < b.max) ?? XG_BUCKETS[XG_BUCKETS.length - 1]!;
      buckets.set(bucket.key, (buckets.get(bucket.key) ?? 0) + 1);
    }

    goalFaceShots.push({
      id: e.id,
      placement: readGoalPlacement(e.metadata),
      goal,
      onTarget: isShotOnTarget(e),
      blocked: isShotBlocked(e),
      xg: xg.xg,
    });

    if (e.x_start == null || e.y_start == null) continue;
    withLocation++;
    points.push({
      id: e.id,
      matchId: e.match_id,
      playerId: e.player_id,
      x: e.x_start,
      y: e.y_start,
      xg: xg.xg ?? null,
      goal,
      onTarget: isShotOnTarget(e),
      blocked: isShotBlocked(e),
    });

    const zone = zoneOf(e.x_start, e.y_start);
    if (zone) {
      const z = zoneAcc.get(zone.index) ?? { shots: 0, goals: 0, xg: 0, valued: 0 };
      z.shots++;
      if (goal) z.goals++;
      if (xg.xg != null) {
        z.xg += xg.xg;
        z.valued++;
      }
      zoneAcc.set(zone.index, z);
    }

    const ch = channelOfY(e.y_start).key;
    const c = channelAcc.get(ch) ?? { shots: 0, goals: 0, xg: 0, valued: 0 };
    c.shots++;
    if (goal) c.goals++;
    if (xg.xg != null) {
      c.xg += xg.xg;
      c.valued++;
    }
    channelAcc.set(ch, c);
  }

  const attempts = shots.length;

  // ---------- touches in the box ----------
  const boxTouchEvents = own.filter((e) => touchInBox(e as never));

  // ---------- carries ----------
  const dribbles = own.filter((e) => e.event_type === "dribble");
  const { paths: carryPaths, progressive, measurable: carryMeasurable } = buildCarryPaths(dribbles);

  // ---------- creation (tagged pass families only) ----------
  const creation: CreationRow[] = CREATION_TYPES.map(({ type, label }) => {
    const rows = own.filter((e) => e.event_type === type && isPassEvent(e));
    return {
      type,
      label,
      totals: ratioTotals(rows),
      fromFinalThird: rows.filter((e) => (e.x_start ?? -1) >= FINAL_THIRD_X).length,
    };
  });

  // ---------- per-match trend ----------
  interface TrendAcc {
    matchId: string;
    shots: number;
    shotsOnTarget: number;
    goals: number;
    xg: number;
    valued: number;
    boxTouches: number;
    creationAttempts: number;
  }
  const trendAcc = new Map<string, TrendAcc>();
  const trendRow = (matchId: string): TrendAcc => {
    const row =
      trendAcc.get(matchId) ??
      ({
        matchId,
        shots: 0,
        shotsOnTarget: 0,
        goals: 0,
        xg: 0,
        valued: 0,
        boxTouches: 0,
        creationAttempts: 0,
      } satisfies TrendAcc);
    trendAcc.set(matchId, row);
    return row;
  };
  for (const { event, xg } of shots) {
    const e = event as unknown as AttackEvent;
    const row = trendRow(e.match_id);
    row.shots++;
    if (isGoalEvent(e)) row.goals++;
    if (isShotOnTarget(e)) row.shotsOnTarget++;
    if (xg.xg != null) {
      row.xg += xg.xg;
      row.valued++;
    }
  }
  for (const e of boxTouchEvents) trendRow(e.match_id).boxTouches++;
  for (const e of own) {
    if (CREATION_TYPES.some((c) => c.type === e.event_type) && isPassEvent(e)) {
      trendRow(e.match_id).creationAttempts++;
    }
  }

  const trends: AttackingTrendRow[] = [...trendAcc.values()].map((r) => ({
    matchId: r.matchId,
    shots: r.shots,
    shotsOnTarget: r.shotsOnTarget,
    goals: r.goals,
    xg: r.valued > 0 ? round2(r.xg) : null,
    xgPerShot: r.valued > 0 ? Math.round((r.xg / r.valued) * 1000) / 1000 : null,
    boxTouches: r.boxTouches,
    creationAttempts: r.creationAttempts,
  }));

  return {
    matches,
    shots: {
      attempts,
      onTarget,
      blocked,
      goals,
      withLocation,
      withoutLocation: attempts - withLocation,
    },
    shotPoints: points,
    shotZones: Array.from({ length: ZONE_COUNT }, (_, i) => {
      const z = zoneAcc.get(i);
      return {
        zone: i,
        label: zoneLabel(i),
        shots: z?.shots ?? 0,
        goals: z?.goals ?? 0,
        xg: z && z.valued > 0 ? round2(z.xg) : null,
      };
    }),
    shotChannels: CHANNELS.map((def) => {
      const c = channelAcc.get(def.key);
      return {
        channel: def.key,
        label: def.label,
        color: def.color,
        shots: c?.shots ?? 0,
        goals: c?.goals ?? 0,
        xg: c && c.valued > 0 ? round2(c.xg) : null,
      };
    }),
    xg: {
      valued,
      unvalued: attempts - valued,
      total: round2(totalXg),
      penalty: round2(penaltyXg),
      nonPenalty: round2(totalXg - penaltyXg),
      penaltyAttempts,
      penaltyGoals,

      perShot: valued > 0 ? Math.round((totalXg / valued) * 1000) / 1000 : null,
      goals,
      goalsMinusXg: valued > 0 ? round2(goals - totalXg) : null,
      buckets: XG_BUCKETS.map((b) => ({
        key: b.key,
        label: b.label,
        count: buckets.get(b.key) ?? 0,
      })),
      locationOnlyShare: safeShare(locationOnly, valued),
    },
    boxTouches: boxTouchEvents.length,
    carries: {
      totals: ratioTotals(dribbles),
      progressive,
      measurable: carryMeasurable,
      unmeasurable: dribbles.length - carryMeasurable,
      paths: carryPaths,
    },
    creation,
    goalFace: goalFaceShots,
    extraEvents: [
      { type: "progressive_pass", label: "Progressive passes" },
      { type: "box_entry", label: "Box entries (tagged)" },
      { type: "penalty_won", label: "Penalties won" },
    ].map((d) => ({ ...d, totals: ratioTotals(own.filter((e) => e.event_type === d.type)) })),
    trends,
    coverage: {
      ownEvents: own.length,
      shotsWithLocation: withLocation,
      shotsWithoutLocation: attempts - withLocation,
      boxTouchesMeasurable: own.filter((e) => e.x_start != null && e.y_start != null).length,
      actionsWithoutStart: own.filter((e) => e.x_start == null || e.y_start == null).length,
    },
    shotConversion: safeShare(goals, attempts),
    onTargetShare: safeShare(onTarget, attempts),
  };
}

// -- Sequence side ---------------------------------------------------------

export interface AttackingSequenceReport {
  sequences: number;
  /** Sequences whose reach could be measured at all. */
  measurableEntries: number;
  finalThirdEntries: number;
  boxEntries: number;
  shotProducing: number;
  shotOnTargetProducing: number;
  goalProducing: number;
  shotsFromSequences: number;
  /** Sequences that entered the final third AND then produced a shot. */
  shotsAfterFinalThirdEntry: number;
  shotsAfterBoxEntry: number;
  /** CONVERSION, 0-100: entries that went on to a shot. */
  finalThirdToShot: number | null;
  boxEntryToShot: number | null;
  sequenceToShot: number | null;
  sequenceToGoal: number | null;
  /** Player involvement in shot- and goal-producing sequences (tagged only). */
  contributors: { playerId: string; sequences: number; shots: number; goals: number }[];
}

/**
 * Attacking read of sequences the engine already built. A final-third entry is
 * counted as progression; whether a shot followed is reported separately, so
 * an entry is never presented as a chance.
 */
export function analyseAttackingSequences(
  sequences: readonly MatchSequence[],
  contributorLimit = 10,
): AttackingSequenceReport {
  let finalThird = 0;
  let box = 0;
  let measurable = 0;
  let shotProducing = 0;
  let onTargetProducing = 0;
  let goalProducing = 0;
  let shotsTotal = 0;
  let ftThenShot = 0;
  let boxThenShot = 0;

  const contrib = new Map<string, { sequences: number; shots: number; goals: number }>();

  for (const s of sequences) {
    const m = s.metrics;
    if (m.finalThirdEntry !== null) measurable++;
    if (m.finalThirdEntry === true) finalThird++;
    if (m.boxEntry === true) box++;
    shotsTotal += m.shots;
    if (m.shots > 0) {
      shotProducing++;
      if (m.finalThirdEntry === true) ftThenShot++;
      if (m.boxEntry === true) boxThenShot++;
    }
    if (m.shotsOnTarget > 0) onTargetProducing++;
    if (m.goals > 0) goalProducing++;

    if (m.shots > 0 || m.goals > 0) {
      for (const playerId of new Set(s.players_involved.filter(Boolean))) {
        const row = contrib.get(playerId) ?? { sequences: 0, shots: 0, goals: 0 };
        row.sequences++;
        row.shots += m.shots;
        row.goals += m.goals;
        contrib.set(playerId, row);
      }
    }
  }

  const total = sequences.length;
  return {
    sequences: total,
    measurableEntries: measurable,
    finalThirdEntries: finalThird,
    boxEntries: box,
    shotProducing,
    shotOnTargetProducing: onTargetProducing,
    goalProducing,
    shotsFromSequences: shotsTotal,
    shotsAfterFinalThirdEntry: ftThenShot,
    shotsAfterBoxEntry: boxThenShot,
    finalThirdToShot: safeShare(ftThenShot, finalThird),
    boxEntryToShot: safeShare(boxThenShot, box),
    sequenceToShot: safeShare(shotProducing, total),
    sequenceToGoal: safeShare(goalProducing, total),
    contributors: [...contrib.entries()]
      .map(([playerId, r]) => ({ playerId, ...r }))
      .sort((a, b) => b.goals - a.goals || b.shots - a.shots || b.sequences - a.sequences)
      .slice(0, contributorLimit),
  };
}

/** Canonical carry classification, shared by Team Profile and the match page. */
export function buildCarryPaths(
  dribbles: readonly {
    id: string;
    player_id: string | null;
    x_start?: number | null;
    y_start?: number | null;
    x_end?: number | null;
    y_end?: number | null;
  }[],
): { paths: CarryPath[]; progressive: number; measurable: number } {
  let progressive = 0;
  let measurable = 0;
  const paths: CarryPath[] = [];
  for (const d of dribbles) {
    if (d.x_start == null || d.x_end == null) continue;
    measurable++;
    const completed = isSuccessOutcome(d as never);
    const isProg = completed && isProgressiveCarry(d.x_start, d.y_start, d.x_end, d.y_end);
    if (isProg) progressive++;
    if (d.y_start == null || d.y_end == null) continue;
    paths.push({
      id: d.id,
      playerId: d.player_id,
      x1: d.x_start,
      y1: d.y_start,
      x2: d.x_end,
      y2: d.y_end,
      completed,
      progressive: isProg,
      boxEntry: completed && !inPenaltyBox(d.x_start, d.y_start) && inPenaltyBox(d.x_end, d.y_end),
    });
  }
  return { paths, progressive, measurable };
}
