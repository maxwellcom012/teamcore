// Possession loss → regain behaviour (own team only).
//
// This module NEVER reconstructs sequences and never re-defines a loss: it
// consumes Sequence Engine output plus the same persisted event rows the engine
// read, and links each lost possession to the next own regain.
//
// Honesty rules:
//   * A "loss" is exactly the engine's LOSS_END_REASONS set. Period ends,
//     proven timing gaps and ambiguous restarts are NOT losses — treating them
//     as turnovers would invent ball losses that were never tagged.
//   * Distance to the regain is measured in TAGGED ACTIONS between the two
//     events in the shared event order — never in seconds, because per-event
//     timing is only available on a minority of matches.
//   * Loss risk per zone is normalized by our own tagged actions with
//     coordinates in that zone: a real, stored denominator. When a zone has no
//     measurable activity the rate is null, never zero.
//   * Nothing here claims to measure the opponent's counter-press or their
//     response. It only describes OUR loss and OUR next regain.

import {
  LOSS_END_REASONS,
  measure,
  orderSequenceEvents,
  type MatchSequence,
  type Measure,
  type SequenceInputEvent,
  type SequenceStartReason,
} from "@/lib/sequences";
import { getPitchThird, segmentsFromPeriods, type PitchThird, type Point, type PeriodOrientationConfig } from "@/lib/pitch-orientation";
import { buildEventContext, type ContextEvent } from "@/lib/football-context";

/** Default action window for the regain proxy. Transparent, not a claim. */
export const REGAIN_ACTION_WINDOW = 5;

/** Start reasons that mean we won the ball back through a defensive action. */
export const REGAIN_START_REASONS: ReadonlySet<SequenceStartReason> = new Set<SequenceStartReason>([
  "turnover_won",
  "interception",
  "tackle_won",
  "save",
  "claim",
]);

/** Start reasons that mean play restarted with a set piece, not a regain. */
export const RESTART_START_REASONS: ReadonlySet<SequenceStartReason> = new Set<SequenceStartReason>([
  "goal_kick",
  "throw_in",
  "corner_won",
  "foul_won",
]);

export type RegainKind = "regain" | "restart" | "none";

export interface LossRegainPair {
  lossSequenceId: string;
  matchId: string | null;
  /** Where the ball was actually lost (last tagged point of the sequence). */
  lossPoint: Point | null;
  lossThird: PitchThird | null;
  /** Why the possession ended, straight from the engine. */
  lossReason: string;
  /** How the ball came back to us, if it did. */
  regainKind: RegainKind;
  regainSequenceId: string | null;
  regainPoint: Point | null;
  regainThird: PitchThird | null;
  /**
   * Tagged actions between the loss and the regain in the shared event order,
   * or null when the regain could not be located in the same period.
   */
  actionsToRegain: number | null;
  /** True when a regain happened within REGAIN_ACTION_WINDOW tagged actions. */
  regainWithinWindow: boolean;
  /** The regaining possession produced a shot. */
  regainProducedShot: boolean;
  /** The regaining possession entered the final third. */
  regainReachedFinalThird: boolean;
}

export interface ZoneLossRisk {
  zone: PitchThird;
  losses: number;
  /** Own tagged actions with coordinates in the zone — the denominator. */
  ownActions: number;
  /** losses ÷ own actions in the zone, or null when nothing is measurable. */
  risk: Measure;
}

export interface PossessionLossAnalysis {
  /** Possessions that ended with us giving the ball away. */
  losses: number;
  /** Losses whose next own possession could be located at all. */
  measurable: number;
  regains: number;
  restarts: number;
  noFollowUp: number;
  /** Share of measurable losses followed by a regain (any distance). */
  regainRate: Measure;
  /** Share of measurable losses regained within the action window. */
  regainWithinWindowRate: Measure;
  /** Of regains, how many produced a shot / reached the final third. */
  regainToShotRate: Measure;
  regainToFinalThirdRate: Measure;
  /** Where we lose the ball. */
  lossByThird: Record<PitchThird, number>;
  /** Where we win it back after a loss. */
  regainByThird: Record<PitchThird, number>;
  zoneRisk: ZoneLossRisk[];
  pairs: LossRegainPair[];
  /** Losses whose end point was never tagged — excluded from the maps. */
  lossesWithoutLocation: number;
  /** Plain-words limitation, shown next to the numbers. */
  note: string;
}

const emptyThirds = (): Record<PitchThird, number> => ({ defensive: 0, middle: 0, attacking: 0 });

const THIRDS: readonly PitchThird[] = ["defensive", "middle", "attacking"];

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
  };
}

export interface PossessionLossInput {
  /** Already scoped/filtered sequences from the shared engine. */
  sequences: readonly MatchSequence[];
  /** The same persisted rows the engine read, per match. */
  eventsByMatch: ReadonlyMap<string, readonly SequenceInputEvent[]>;
  /** Attack direction per match, so zones are read in the oriented frame. */
  orientationByMatch: ReadonlyMap<string, PeriodOrientationConfig>;
  actionWindow?: number;
}

export function analysePossessionLoss(input: PossessionLossInput): PossessionLossAnalysis {
  const window = input.actionWindow ?? REGAIN_ACTION_WINDOW;

  // One shared order per match, identical to the engine's.
  const orderIndex = new Map<string, Map<string, number>>();
  for (const [matchId, events] of input.eventsByMatch) {
    const idx = new Map<string, number>();
    orderSequenceEvents(events).forEach((e, i) => idx.set(e.id, i));
    orderIndex.set(matchId, idx);
  }

  // Sequences per match+period, in engine order.
  const byMatchPeriod = new Map<string, MatchSequence[]>();
  for (const s of input.sequences) {
    const key = `${s.match_id ?? "?"}|${s.period}`;
    const list = byMatchPeriod.get(key);
    if (list) list.push(s);
    else byMatchPeriod.set(key, [s]);
  }
  for (const list of byMatchPeriod.values()) list.sort((a, b) => a.index - b.index);

  const pairs: LossRegainPair[] = [];
  const lossByThird = emptyThirds();
  const regainByThird = emptyThirds();
  let lossesWithoutLocation = 0;

  for (const list of byMatchPeriod.values()) {
    for (let i = 0; i < list.length; i++) {
      const s = list[i]!;
      if (!LOSS_END_REASONS.has(s.end_reason)) continue;

      const lossPoint = s.metrics.endPoint;
      const lossThird = lossPoint ? getPitchThird(lossPoint) : null;
      if (lossThird) lossByThird[lossThird]++;
      else lossesWithoutLocation++;

      const next = list[i + 1] ?? null;
      const regainKind: RegainKind = !next
        ? "none"
        : REGAIN_START_REASONS.has(next.start_reason)
          ? "regain"
          : RESTART_START_REASONS.has(next.start_reason)
            ? "restart"
            : "none";

      let actionsToRegain: number | null = null;
      if (next && s.match_id) {
        const idx = orderIndex.get(s.match_id);
        const from = idx?.get(s.end_event_id);
        const to = idx?.get(next.start_event_id);
        if (from !== undefined && to !== undefined && to > from) actionsToRegain = to - from;
      }

      const regainPoint = regainKind === "regain" ? (next?.metrics.startPoint ?? null) : null;
      const regainThird = regainPoint ? getPitchThird(regainPoint) : null;
      if (regainKind === "regain" && regainThird) regainByThird[regainThird]++;

      pairs.push({
        lossSequenceId: s.sequence_id,
        matchId: s.match_id,
        lossPoint,
        lossThird,
        lossReason: s.end_reason,
        regainKind,
        regainSequenceId: regainKind === "regain" ? (next?.sequence_id ?? null) : null,
        regainPoint,
        regainThird,
        actionsToRegain,
        regainWithinWindow:
          regainKind === "regain" && actionsToRegain !== null && actionsToRegain <= window,
        regainProducedShot: regainKind === "regain" && (next?.metrics.shots ?? 0) > 0,
        regainReachedFinalThird: regainKind === "regain" && next?.metrics.finalThirdEntry === true,
      });
    }
  }

  // Zone risk: losses ÷ own tagged actions with coordinates in the same zone.
  const ownActionsByThird = emptyThirds();
  for (const [matchId, events] of input.eventsByMatch) {
    const orientation = input.orientationByMatch.get(matchId);
    if (!orientation) continue;
    const segments = segmentsFromPeriods(orientation);
    for (const e of events) {
      if ((e.side ?? "own") === "opponent") continue;
      const ctx = buildEventContext(toContext(e), segments);
      const point = ctx.start ?? ctx.end;
      if (!point) continue;
      ownActionsByThird[getPitchThird(point)]++;
    }
  }

  const measurable = pairs.filter((p) => p.regainKind !== "none" || p.actionsToRegain !== null).length;
  const regains = pairs.filter((p) => p.regainKind === "regain").length;
  const restarts = pairs.filter((p) => p.regainKind === "restart").length;

  return {
    losses: pairs.length,
    measurable,
    regains,
    restarts,
    noFollowUp: pairs.length - regains - restarts,
    regainRate: measure(regains, measurable, pairs.length),
    regainWithinWindowRate: measure(
      pairs.filter((p) => p.regainWithinWindow).length,
      measurable,
      pairs.length,
    ),
    regainToShotRate: measure(pairs.filter((p) => p.regainProducedShot).length, regains),
    regainToFinalThirdRate: measure(
      pairs.filter((p) => p.regainReachedFinalThird).length,
      regains,
    ),
    lossByThird,
    regainByThird,
    zoneRisk: THIRDS.map((zone) => ({
      zone,
      losses: lossByThird[zone],
      ownActions: ownActionsByThird[zone],
      risk: measure(lossByThird[zone], ownActionsByThird[zone]),
    })),
    pairs,
    lossesWithoutLocation,
    note: `A loss is a possession we ended by giving the ball away. Distance to the regain is counted in tagged actions (window ${window}), not seconds — per-event timing is not available on most matches. Loss risk is losses ÷ our own tagged actions with coordinates in the same zone. Nothing describes the opponent's play.`,
  };
}
