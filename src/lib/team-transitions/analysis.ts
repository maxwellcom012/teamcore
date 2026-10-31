// Team Transition Analysis — Phase 8.7.
//
// Own-team only. A transition is read from data that already exists:
//   * ATTACKING TRANSITION  — an own possession sequence whose tagged start is
//     an explicit regain (turnover won, interception, won tackle, save, claim).
//   * DEFENSIVE TRANSITION  — an own possession sequence that ends in a tagged
//     loss, plus what was tagged immediately afterwards.
//
// Nothing here re-derives sequences, outcomes, shots, families or geometry.
// Every meaning comes from the shared layers:
//   * Sequence Engine        — sequences, start/end reasons, metrics, outcomes
//   * sequence-semantics     — regain / on-ball / restart identity
//   * action-taxonomy        — defensive families, ball losses
//   * pitch-orientation      — normalized thirds and channels
//   * conceded-goal          — the conceded-goal event type
//
// Honesty rules (hard requirements of this phase):
//   * No pressing, PPDA, packing, pitch control or opponent-pressure metric is
//     produced here — the taxonomy carries no opponent possession data.
//   * No duration-based "fast transition" verdict. Timing is only reported as
//     reliable / unreliable counts, never turned into a classification.
//   * A rate exists only where a measurable denominator exists; otherwise null.
//   * Spatial facts require tagged coordinates. Missing coordinates are counted
//     and reported, never guessed.
//   * A conceded goal is only linked to a loss when the tagged order places it
//     before our next on-ball action, and that link is labelled as derived.

import {
  isBallLoss,
  isDefensiveAction,
} from "@/lib/matches/action-taxonomy";
import { CONCEDED_GOAL_TYPE } from "@/lib/matches/conceded-goal";
import {
  channelOf,
  isOwnOnBallAction,
  isRegainEvent,
  isRestartEvent,
  type MatchSequence,
  type PitchChannel,
  type SequenceEndReason,
  type SequenceOutcome,
  type SequenceStartReason,
} from "@/lib/sequences";
import type { PitchThird } from "@/lib/pitch-orientation";

// -- Input -----------------------------------------------------------------

/** The persisted event columns this layer reads. Never mutated. */
export interface TransitionEvent {
  id: string;
  match_id?: string | null;
  period?: string | null;
  minute?: number | null;
  second?: number | null;
  event_type?: string | null;
  outcome?: string | null;
  side?: string | null;
  player_id?: string | null;
  /** Read only for provenance (clip lookup). Never used for ordering. */
  video_start_ms?: number | null;
  video_source_id?: string | null;
}

/** Regains — the only starts that make a possession an attacking transition. */
export const REGAIN_START_REASONS: readonly SequenceStartReason[] = [
  "turnover_won",
  "interception",
  "tackle_won",
  "save",
  "claim",
];

/** Ends that mean the ball was actually handed over. */
export const LOSS_END_REASONS: readonly SequenceEndReason[] = [
  "turnover_lost",
  "unsuccessful_action",
  "offside",
  "foul_committed",
  "corner_conceded",
];

const PERIOD_ORDER = [
  "first_half",
  "second_half",
  "extra_time_first",
  "extra_time_second",
  "penalties",
];

// -- Output ---------------------------------------------------------------

export const TRANSITION_THIRDS: readonly PitchThird[] = ["defensive", "middle", "attacking"];
export const THIRD_LABEL: Record<PitchThird, string> = {
  defensive: "Defensive third",
  middle: "Middle third",
  attacking: "Final third",
};
export const CHANNEL_LABEL: Record<PitchChannel, string> = {
  left: "Left",
  central: "Central",
  right: "Right",
};

export interface TransitionPoint {
  x: number;
  y: number;
}

export interface AttackingTransitionRow {
  sequenceId: string;
  matchId: string | null;
  /** How we won the ball back — read straight from the tagged start. */
  regainSource: SequenceStartReason;
  regainThird: PitchThird | null;
  regainChannel: PitchChannel | null;
  /** Normalized start / end (engine frame: y = length toward our attack). */
  start: TransitionPoint | null;
  end: TransitionPoint | null;
  /** Event type of the first own on-ball action after the regain. */
  firstAction: string | null;
  firstActionPlayerId: string | null;
  passes: number;
  completedPasses: number;
  progressiveActions: number;
  thirdsEntered: number | null;
  reachedFinalThird: boolean | null;
  boxEntry: boolean | null;
  shots: number;
  shotsOnTarget: number;
  goals: number;
  outcome: SequenceOutcome;
  players: string[];
  events: number;
  timingReliable: boolean;
  videoAvailable: boolean;
}

export interface DefensiveTransitionRow {
  sequenceId: string;
  matchId: string | null;
  /** How we lost it — the tagged end reason of our possession. */
  lossReason: SequenceEndReason;
  lossThird: PitchThird | null;
  lossChannel: PitchChannel | null;
  loss: TransitionPoint | null;
  /** The player and action on the sequence-ending event, when tagged. */
  lossPlayerId: string | null;
  lossAction: string | null;
  /** Own defensive actions tagged before our next on-ball action. */
  defensiveActions: number;
  /** True only when a tagged regain follows before we touch the ball again. */
  recovered: boolean;
  /**
   * A conceded goal tagged after the loss and before our next on-ball action.
   * Derived from the tagged order — never from cause, route or scorer.
   */
  concededLinked: boolean;
  outcome: DefensiveTransitionOutcome;
  /**
   * Additive provenance — copied from rows already loaded, never computed into
   * any count above. Ordering is the existing tagged order (period, minute,
   * second); no tie-break is added here.
   */
  provenance?: DefensiveTransitionProvenance;
}

export interface DefensiveTransitionProvenance {
  lossEventId: string | null;
  /** Recorded period of the loss event; null when not recorded. */
  period: string | null;
  minute: number | null;
  second: number | null;
  /** First recorded event after the loss in the same period, if any. */
  nextEventId: string | null;
  nextEventType: string | null;
  nextEventSide: "own" | "opponent" | null;
  /** Taxonomy family of that next event (same shared predicates as the window). */
  nextEventFamily:
    | "own_regain"
    | "own_defensive"
    | "own_on_ball"
    | "restart"
    | "opponent_tag"
    | "conceded_goal"
    | "other"
    | "none";
  /** The tagged regain that set `recovered`, if any. */
  regainEventId: string | null;
  /** index(regain) − index(loss) in the existing tagged order; null without regain. */
  regainIndexDistance: number | null;
  /** Optional canonical window certification. Legacy rows do not supply it. */
  regainOrderEvidence?: {
    certified: true;
    sequenceId: string;
    lossEventId: string;
    regainEventId: string;
    lossIndex: number;
    regainIndex: number;
    windowStartIndex: number;
    windowEndIndex: number;
    validWindow: true;
  };
  /** True when any event from the loss to the end of its window shares its (period, minute, second) with a neighbour — order there is input order, not evidence. */
  orderTied: boolean;
  /** Recorded video timing on the loss event (ms into the source), else null. */
  videoStartMs: number | null;
  videoSourceId: string | null;
}

export type DefensiveTransitionOutcome =
  | "ball_recovered"
  | "goal_conceded"
  | "defensive_action_only"
  | "not_tagged";

export const DEFENSIVE_OUTCOMES: readonly DefensiveTransitionOutcome[] = [
  "ball_recovered",
  "goal_conceded",
  "defensive_action_only",
  "not_tagged",
];

export const DEFENSIVE_OUTCOME_LABEL: Record<DefensiveTransitionOutcome, string> = {
  ball_recovered: "Ball recovered",
  goal_conceded: "Goal conceded",
  defensive_action_only: "Defensive action only",
  not_tagged: "Nothing tagged after the loss",
};

export interface CountRow {
  key: string;
  label: string;
  count: number;
  /** Share of the measurable total, 0-100, or null when nothing is measurable. */
  share: number | null;
}

export interface TransitionFunnel {
  /** Attacking transitions in scope. */
  transitions: number;
  /** Transitions whose spatial questions can be answered at all. */
  spatiallyMeasurable: number;
  reachedFinalThird: number;
  boxEntries: number;
  withShot: number;
  withShotOnTarget: number;
  withGoal: number;
  toFinalThird: number | null;
  toBox: number | null;
  toShot: number | null;
  toShotOnTarget: number | null;
  toGoal: number | null;
}

export interface TransitionPlayerRow {
  playerId: string;
  transitions: number;
  firstActions: number;
  shots: number;
  goals: number;
}

export interface TransitionTrendRow {
  matchId: string;
  attackingTransitions: number;
  reachedFinalThird: number;
  boxEntries: number;
  shots: number;
  goals: number;
  defensiveTransitions: number;
  recovered: number;
  conceded: number;
}

export interface TransitionCoverage {
  sequences: number;
  attackingTransitions: number;
  /** Own possessions whose start was never tagged — kept out of comparisons. */
  unknownStarts: number;
  withStartLocation: number;
  withoutStartLocation: number;
  withProgressionPath: number;
  timingReliable: number;
  timingUnreliable: number;
  videoAvailable: number;
  concededGoals: number;
  concededLinkedToLoss: number;
}

export interface TeamTransitionAnalysis {
  matches: number;
  attacking: {
    rows: AttackingTransitionRow[];
    bySource: CountRow[];
    byRegainThird: CountRow[];
    byRegainChannel: CountRow[];
    byFirstAction: CountRow[];
    byOutcome: CountRow[];
    funnel: TransitionFunnel;
    players: TransitionPlayerRow[];
  };
  defensive: {
    rows: DefensiveTransitionRow[];
    byLossReason: CountRow[];
    byLossThird: CountRow[];
    byOutcome: CountRow[];
    total: number;
    recovered: number;
    conceded: number;
    recoveryRate: number | null;
  };
  trends: TransitionTrendRow[];
  coverage: TransitionCoverage;
}

// -- Helpers --------------------------------------------------------------

const round2 = (v: number) => Math.round(v * 100) / 100;
const share = (part: number, whole: number): number | null =>
  whole > 0 ? round2((part * 100) / whole) : null;

const isOwn = (e: TransitionEvent) => (e.side ?? "own") !== "opponent";

const asSequenceEvent = (e: TransitionEvent) =>
  ({
    id: e.id,
    period: (e.period ?? "first_half") as never,
    event_type: e.event_type ?? undefined,
    outcome: e.outcome ?? null,
    side: e.side ?? null,
    player_id: e.player_id ?? null,
  }) as Parameters<typeof isRegainEvent>[0];

const clockOf = (e: TransitionEvent) =>
  (PERIOD_ORDER.indexOf(e.period ?? "first_half") + 1) * 1_000_000 +
  (e.minute ?? 0) * 60 +
  (e.second ?? 0);

function countRows<K extends string>(
  keys: readonly K[],
  counts: Map<string, number>,
  label: (k: K) => string,
  total: number,
): CountRow[] {
  return keys.map((k) => {
    const count = counts.get(k) ?? 0;
    return { key: k, label: label(k), count, share: share(count, total) };
  });
}

const humanEvent = (type: string) =>
  type.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

const bump = (m: Map<string, number>, k: string | null | undefined) => {
  if (!k) return;
  m.set(k, (m.get(k) ?? 0) + 1);
};

const finiteOrNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

function provenanceOf(
  lossEvent: TransitionEvent | null,
  list: readonly TransitionEvent[],
  from: number,
  windowEnd: number,
  regainIndex: number,
): DefensiveTransitionProvenance {
  const next =
    from >= 0 && from + 1 < list.length &&
    (list[from + 1]!.period ?? null) === (lossEvent?.period ?? null)
      ? list[from + 1]!
      : null;
  let orderTied = false;
  if (from >= 0) {
    const lo = Math.max(0, from - 1);
    const hi = Math.min(list.length - 1, Math.max(windowEnd, from) + 1);
    for (let i = lo; i < hi; i++) {
      const a = list[i]!;
      const b = list[i + 1]!;
      if ((a.period ?? null) === (b.period ?? null) && clockOf(a) === clockOf(b)) {
        orderTied = true;
        break;
      }
    }
  }
  let nextEventFamily: DefensiveTransitionProvenance["nextEventFamily"] = "none";
  if (next) {
    const se = asSequenceEvent(next);
    nextEventFamily =
      next.event_type === CONCEDED_GOAL_TYPE
        ? "conceded_goal"
        : !isOwn(next)
          ? "opponent_tag"
          : isRegainEvent(se)
            ? "own_regain"
            : isRestartEvent(se)
              ? "restart"
              : isDefensiveAction(next as never)
                ? "own_defensive"
                : isOwnOnBallAction(se)
                  ? "own_on_ball"
                  : "other";
  }
  return {
    lossEventId: lossEvent?.id ?? null,
    period: lossEvent?.period ?? null,
    minute: finiteOrNull(lossEvent?.minute),
    second: finiteOrNull(lossEvent?.second),
    nextEventId: next?.id ?? null,
    nextEventType: next?.event_type ?? null,
    nextEventSide: next ? (isOwn(next) ? "own" : "opponent") : null,
    nextEventFamily,
    regainEventId: regainIndex >= 0 ? list[regainIndex]!.id : null,
    regainIndexDistance: regainIndex >= 0 ? regainIndex - from : null,
    orderTied,
    videoStartMs: finiteOrNull(lossEvent?.video_start_ms),
    videoSourceId: lossEvent?.video_source_id ?? null,
  };
}

// -- Main -----------------------------------------------------------------

export function analyseTeamTransitions(
  sequences: readonly MatchSequence[],
  events: readonly TransitionEvent[],
  matches: number,
): TeamTransitionAnalysis {
  const eventById = new Map(events.map((e) => [e.id, e]));

  /** Every event of a match, in tagged order — used for what follows a loss. */
  const timeline = new Map<string, TransitionEvent[]>();
  for (const e of events) {
    const id = e.match_id;
    if (!id) continue;
    const list = timeline.get(id);
    if (list) list.push(e);
    else timeline.set(id, [e]);
  }
  for (const list of timeline.values()) list.sort((a, b) => clockOf(a) - clockOf(b));
  const indexOf = new Map<string, number>();
  for (const list of timeline.values()) {
    list.forEach((e, i) => indexOf.set(e.id, i));
  }

  const regainStarts = new Set<string>(REGAIN_START_REASONS);
  const lossEnds = new Set<string>(LOSS_END_REASONS);

  // ---------- attacking transitions ----------
  const attackingRows: AttackingTransitionRow[] = [];
  let unknownStarts = 0;

  for (const s of sequences) {
    if (!s.startKnown) {
      unknownStarts++;
      continue;
    }
    if (!regainStarts.has(s.start_reason)) continue;

    let firstAction: string | null = null;
    let firstActionPlayerId: string | null = null;
    for (const id of s.event_ids) {
      const e = eventById.get(id);
      if (!e || !isOwn(e)) continue;
      if (!isOwnOnBallAction(asSequenceEvent(e))) continue;
      firstAction = e.event_type ?? null;
      firstActionPlayerId = e.player_id ?? null;
      break;
    }

    const m = s.metrics;
    attackingRows.push({
      sequenceId: s.sequence_id,
      matchId: s.match_id,
      regainSource: s.start_reason,
      regainThird: m.startThird,
      regainChannel: m.startPoint ? channelOf(m.startPoint) : null,
      start: m.startPoint,
      end: m.endPoint,
      firstAction,
      firstActionPlayerId,
      passes: m.passes,
      completedPasses: m.completedPasses,
      progressiveActions: m.progressiveActions,
      thirdsEntered: m.thirdsEntered,
      reachedFinalThird: m.finalThirdEntry,
      boxEntry: m.boxEntry,
      shots: m.shots,
      shotsOnTarget: m.shotsOnTarget,
      goals: m.goals,
      outcome: s.outcome,
      players: s.players_involved,
      events: s.event_count,
      timingReliable: m.timingReliable,
      videoAvailable: s.video.status === "available",
    });
  }

  const sourceCounts = new Map<string, number>();
  const regainThirdCounts = new Map<string, number>();
  const regainChannelCounts = new Map<string, number>();
  const firstActionCounts = new Map<string, number>();
  const outcomeCounts = new Map<string, number>();
  const playerAcc = new Map<string, TransitionPlayerRow>();

  let withStartLocation = 0;
  let withProgressionPath = 0;
  let spatiallyMeasurable = 0;
  let reachedFinalThird = 0;
  let boxEntries = 0;
  let withShot = 0;
  let withShotOnTarget = 0;
  let withGoal = 0;
  let timingReliable = 0;
  let videoAvailable = 0;

  for (const r of attackingRows) {
    bump(sourceCounts, r.regainSource);
    bump(regainThirdCounts, r.regainThird);
    bump(regainChannelCounts, r.regainChannel);
    bump(firstActionCounts, r.firstAction ?? "not_tagged");
    bump(outcomeCounts, r.outcome);
    if (r.start) withStartLocation++;
    if (r.start && r.end) withProgressionPath++;
    if (r.reachedFinalThird !== null) spatiallyMeasurable++;
    if (r.reachedFinalThird === true) reachedFinalThird++;
    if (r.boxEntry === true) boxEntries++;
    if (r.shots > 0) withShot++;
    if (r.shotsOnTarget > 0) withShotOnTarget++;
    if (r.goals > 0) withGoal++;
    if (r.timingReliable) timingReliable++;
    if (r.videoAvailable) videoAvailable++;

    for (const p of r.players) {
      const row =
        playerAcc.get(p) ??
        { playerId: p, transitions: 0, firstActions: 0, shots: 0, goals: 0 };
      row.transitions++;
      row.shots += r.shots;
      row.goals += r.goals;
      playerAcc.set(p, row);
    }
    if (r.firstActionPlayerId) {
      const row =
        playerAcc.get(r.firstActionPlayerId) ??
        {
          playerId: r.firstActionPlayerId,
          transitions: 0,
          firstActions: 0,
          shots: 0,
          goals: 0,
        };
      row.firstActions++;
      playerAcc.set(r.firstActionPlayerId, row);
    }
  }

  const attackingTotal = attackingRows.length;

  // ---------- defensive transitions ----------
  const defensiveRows: DefensiveTransitionRow[] = [];
  const lossReasonCounts = new Map<string, number>();
  const lossThirdCounts = new Map<string, number>();
  const defOutcomeCounts = new Map<string, number>();
  let concededLinkedToLoss = 0;

  for (const s of sequences) {
    if (!lossEnds.has(s.end_reason)) continue;
    const lossEvent = eventById.get(s.end_event_id) ?? null;
    const list = s.match_id ? (timeline.get(s.match_id) ?? []) : [];
    const from = lossEvent ? (indexOf.get(lossEvent.id) ?? -1) : -1;

    let defensiveActions = 0;
    let recovered = false;
    let concededLinked = false;
    let regainIndex = -1;
    let windowEnd = from;

    if (from >= 0) {
      for (let i = from + 1; i < list.length; i++) {
        const e = list[i]!;
        // A period boundary ends the window: nothing is carried across halves.
        if ((e.period ?? null) !== (lossEvent?.period ?? null)) break;
        windowEnd = i;
        if (e.event_type === CONCEDED_GOAL_TYPE) {
          concededLinked = true;
          break;
        }
        if (!isOwn(e)) continue;
        const se = asSequenceEvent(e);
        if (isRegainEvent(se)) {
          recovered = true;
          regainIndex = i;
          if (isDefensiveAction(e as never)) defensiveActions++;
          break;
        }
        if (isDefensiveAction(e as never)) {
          defensiveActions++;
          continue;
        }
        // We have the ball again through an on-ball action with no tagged
        // regain in between: the window closes, nothing is inferred.
        if (isOwnOnBallAction(se)) break;
      }
    }

    const outcome: DefensiveTransitionOutcome = concededLinked
      ? "goal_conceded"
      : recovered
        ? "ball_recovered"
        : defensiveActions > 0
          ? "defensive_action_only"
          : "not_tagged";
    if (concededLinked) concededLinkedToLoss++;

    const m = s.metrics;
    const row: DefensiveTransitionRow = {
      sequenceId: s.sequence_id,
      matchId: s.match_id,
      lossReason: s.end_reason,
      lossThird: m.endThird,
      lossChannel: m.endPoint ? channelOf(m.endPoint) : null,
      loss: m.endPoint,
      lossPlayerId: lossEvent?.player_id ?? null,
      lossAction: lossEvent?.event_type ?? null,
      defensiveActions,
      recovered,
      concededLinked,
      outcome,
      provenance: provenanceOf(lossEvent, list, from, windowEnd, regainIndex),
    };
    defensiveRows.push(row);
    bump(lossReasonCounts, row.lossReason);
    bump(lossThirdCounts, row.lossThird);
    bump(defOutcomeCounts, row.outcome);
  }

  const defensiveTotal = defensiveRows.length;
  const recoveredCount = defensiveRows.filter((r) => r.recovered).length;
  const concededCount = defensiveRows.filter((r) => r.concededLinked).length;

  // ---------- per-match trend ----------
  const trendAcc = new Map<string, TransitionTrendRow>();
  const trend = (matchId: string) => {
    const row =
      trendAcc.get(matchId) ??
      {
        matchId,
        attackingTransitions: 0,
        reachedFinalThird: 0,
        boxEntries: 0,
        shots: 0,
        goals: 0,
        defensiveTransitions: 0,
        recovered: 0,
        conceded: 0,
      };
    trendAcc.set(matchId, row);
    return row;
  };
  for (const r of attackingRows) {
    if (!r.matchId) continue;
    const row = trend(r.matchId);
    row.attackingTransitions++;
    if (r.reachedFinalThird === true) row.reachedFinalThird++;
    if (r.boxEntry === true) row.boxEntries++;
    row.shots += r.shots;
    row.goals += r.goals;
  }
  for (const r of defensiveRows) {
    if (!r.matchId) continue;
    const row = trend(r.matchId);
    row.defensiveTransitions++;
    if (r.recovered) row.recovered++;
    if (r.concededLinked) row.conceded++;
  }

  const concededGoals = events.filter((e) => e.event_type === CONCEDED_GOAL_TYPE).length;
  const losses = events.filter((e) => isOwn(e) && isBallLoss(e as never)).length;
  void losses; // volume of tagged losses is owned by the Defending page.

  const startReasonKeys = REGAIN_START_REASONS as readonly string[];
  const firstActionKeys = [...firstActionCounts.keys()].sort(
    (a, b) => (firstActionCounts.get(b) ?? 0) - (firstActionCounts.get(a) ?? 0),
  );
  const outcomeKeys = [...outcomeCounts.keys()].sort(
    (a, b) => (outcomeCounts.get(b) ?? 0) - (outcomeCounts.get(a) ?? 0),
  );
  const lossReasonKeys = LOSS_END_REASONS as readonly string[];

  return {
    matches,
    attacking: {
      rows: attackingRows,
      bySource: countRows(startReasonKeys, sourceCounts, (k) => humanEvent(k), attackingTotal),
      byRegainThird: countRows(
        TRANSITION_THIRDS,
        regainThirdCounts,
        (k) => THIRD_LABEL[k],
        withStartLocation,
      ),
      byRegainChannel: countRows(
        ["left", "central", "right"] as const,
        regainChannelCounts,
        (k) => CHANNEL_LABEL[k],
        withStartLocation,
      ),
      byFirstAction: countRows(
        firstActionKeys,
        firstActionCounts,
        (k) => (k === "not_tagged" ? "Not tagged" : humanEvent(k)),
        attackingTotal,
      ),
      byOutcome: countRows(outcomeKeys, outcomeCounts, (k) => humanEvent(k), attackingTotal),
      funnel: {
        transitions: attackingTotal,
        spatiallyMeasurable,
        reachedFinalThird,
        boxEntries,
        withShot,
        withShotOnTarget,
        withGoal,
        toFinalThird: share(reachedFinalThird, spatiallyMeasurable),
        toBox: share(boxEntries, spatiallyMeasurable),
        toShot: share(withShot, attackingTotal),
        toShotOnTarget: share(withShotOnTarget, attackingTotal),
        toGoal: share(withGoal, attackingTotal),
      },
      players: [...playerAcc.values()].sort(
        (a, b) => b.transitions - a.transitions || b.goals - a.goals,
      ),
    },
    defensive: {
      rows: defensiveRows,
      byLossReason: countRows(
        lossReasonKeys,
        lossReasonCounts,
        (k) => humanEvent(k),
        defensiveTotal,
      ),
      byLossThird: countRows(
        TRANSITION_THIRDS,
        lossThirdCounts,
        (k) => THIRD_LABEL[k],
        defensiveRows.filter((r) => r.lossThird !== null).length,
      ),
      byOutcome: countRows(
        DEFENSIVE_OUTCOMES,
        defOutcomeCounts,
        (k) => DEFENSIVE_OUTCOME_LABEL[k],
        defensiveTotal,
      ),
      total: defensiveTotal,
      recovered: recoveredCount,
      conceded: concededCount,
      recoveryRate: share(recoveredCount, defensiveTotal),
    },
    trends: [...trendAcc.values()],
    coverage: {
      sequences: sequences.length,
      attackingTransitions: attackingTotal,
      unknownStarts,
      withStartLocation,
      withoutStartLocation: attackingTotal - withStartLocation,
      withProgressionPath,
      timingReliable,
      timingUnreliable: attackingTotal - timingReliable,
      videoAvailable,
      concededGoals,
      concededLinkedToLoss,
    },
  };
}
