// Canonical action families — the ONE place that decides which tagged event
// types belong to passing, shooting, ball recovery, ball loss and defensive
// work, and how their totals are calculated.
//
// Why this file exists: before it, "a pass", "a recovery" and "pass accuracy"
// were re-declared inside team statistics, player statistics, the analytics
// metrics, the visualization maps and the possession engine. Any drift between
// those copies produced different numbers for the same match. Every module now
// imports these definitions instead of writing its own.
//
// Rules that must never be broken here:
//   * A goal is the RESULT of a shot, never an extra shot (see shot-resolution).
//   * Success and failure meaning comes only from outcome-classification.
//   * Events whose result was never tagged are reported as undecided — never
//     guessed into success or failure, and never included in a denominator.
//   * Nothing in this module edits, deletes or re-tags stored events; all
//     correction happens at read time.

import {
  isFailureOutcome,
  isSuccessOutcome,
  type ClassifiableEvent,
} from "./outcome-classification";

// ---------------------------------------------------------------------------
// Passing
// ---------------------------------------------------------------------------

/** Every event type that is a pass attempt. Order is display order. */
export const PASS_EVENT_TYPES = [
  "pass",
  "pass_key",
  "cross",
  "through_ball",
  "long_ball",
] as const;
const PASS_SET = new Set<string>(PASS_EVENT_TYPES);

export function isPassEvent(e: ClassifiableEvent): boolean {
  return PASS_SET.has(e.event_type ?? "");
}

export interface RatioTotals {
  attempts: number;
  successful: number;
  unsuccessful: number;
  /** Attempts whose result was never tagged or has no defined meaning. */
  undecided: number;
  /** successful + unsuccessful — the only honest denominator. */
  decided: number;
  /** successful / decided × 100, or null when nothing is decided. */
  accuracy: number | null;
}

/** Success share of any outcome-based family, counted the same way everywhere. */
export function ratioTotals(events: readonly ClassifiableEvent[]): RatioTotals {
  let successful = 0;
  let unsuccessful = 0;
  for (const e of events) {
    if (isSuccessOutcome(e)) successful++;
    else if (isFailureOutcome(e)) unsuccessful++;
  }
  const attempts = events.length;
  const decided = successful + unsuccessful;
  return {
    attempts,
    successful,
    unsuccessful,
    undecided: attempts - decided,
    decided,
    accuracy: decided > 0 ? (successful / decided) * 100 : null,
  };
}

/** Pass volume and accuracy for a set of events (non-pass rows are ignored). */
export function passTotals(events: readonly ClassifiableEvent[]): RatioTotals {
  return ratioTotals(events.filter(isPassEvent));
}

// ---------------------------------------------------------------------------
// Ball recovery / ball loss
// ---------------------------------------------------------------------------

/**
 * Regaining the ball. A tackle only counts when its result says the ball was
 * won; an interception or a tagged turnover_won is a recovery by definition.
 * Duels are deliberately excluded: winning a duel does not always mean the
 * team gained possession, and inferring it would invent data.
 */
export const RECOVERY_EVENT_TYPES = ["interception", "turnover_won"] as const;
const RECOVERY_SET = new Set<string>(RECOVERY_EVENT_TYPES);

export function isBallRecovery(e: ClassifiableEvent): boolean {
  if (RECOVERY_SET.has(e.event_type ?? "")) return true;
  return e.event_type === "tackle" && isSuccessOutcome(e);
}

/** Losing the ball — only ever read from the tag, never inferred from a pass. */
export function isBallLoss(e: ClassifiableEvent): boolean {
  return e.event_type === "turnover_lost";
}

/** Defensive work, whether or not the ball was regained. */
export const DEFENSIVE_ACTION_TYPES = [
  "tackle",
  "interception",
  "clearance",
  "block",
  "duel",
  "aerial_duel",
  "turnover_won",
] as const;
const DEFENSIVE_SET = new Set<string>(DEFENSIVE_ACTION_TYPES);

export function isDefensiveAction(e: ClassifiableEvent): boolean {
  return DEFENSIVE_SET.has(e.event_type ?? "");
}

/** Window used to recognise the same regain tagged twice. */
export const RECOVERY_PAIR_WINDOW_SECONDS = 5;

export interface TimedActionEvent extends ClassifiableEvent {
  id: string;
  match_id?: string | null;
  player_id?: string | null;
  side?: string | null;
  minute?: number | null;
  second?: number | null;
}

const clock = (e: TimedActionEvent) => (e.minute ?? 0) * 60 + (e.second ?? 0);

/**
 * One row per regain. A won tackle and a `turnover_won` describing the same
 * moment (same match, same actor, within the pairing window) are counted once.
 * The stored rows are untouched — only the read collapses them.
 */
export function resolveRecoveries<T extends TimedActionEvent>(events: readonly T[]): T[] {
  const recoveries = events.filter(isBallRecovery);
  const kept: T[] = [];
  for (const e of recoveries) {
    if (e.event_type !== "turnover_won") {
      kept.push(e);
      continue;
    }
    const pairedWithTackle = recoveries.some(
      (o) =>
        o !== e &&
        o.event_type === "tackle" &&
        (o.match_id ?? null) === (e.match_id ?? null) &&
        (o.player_id && e.player_id
          ? o.player_id === e.player_id
          : (o.side ?? null) === (e.side ?? null)) &&
        Math.abs(clock(o) - clock(e)) <= RECOVERY_PAIR_WINDOW_SECONDS,
    );
    if (!pairedWithTackle) kept.push(e);
  }
  return kept;
}

export interface RecoveryTotals {
  recoveries: number;
  interceptions: number;
  tacklesWon: number;
  tackleAttempts: number;
  /** Recovery rows collapsed because the same regain was tagged twice. */
  duplicateRows: number;
  losses: number;
  defensiveActions: number;
}

export function recoveryTotals(events: readonly TimedActionEvent[]): RecoveryTotals {
  const resolved = resolveRecoveries(events);
  const tackles = events.filter((e) => e.event_type === "tackle");
  return {
    recoveries: resolved.length,
    interceptions: events.filter((e) => e.event_type === "interception").length,
    tacklesWon: tackles.filter(isSuccessOutcome).length,
    tackleAttempts: tackles.length,
    duplicateRows: events.filter(isBallRecovery).length - resolved.length,
    losses: events.filter(isBallLoss).length,
    defensiveActions: events.filter(isDefensiveAction).length,
  };
}

// -- On-ball families ------------------------------------------------------
// One definition of "possession action" and "attacking action", shared by the
// heat maps, the channel maps and any metric that needs them, so two screens
// can never disagree about which events they drew.

/** Actions where we are in control of the ball, including restarts. */
export const POSSESSION_ACTION_TYPES = [
  ...PASS_EVENT_TYPES,
  "dribble",
  "throw_in",
  "corner",
  "free_kick",
  "goal_kick",
] as const;
const POSSESSION_ACTION_SET = new Set<string>(POSSESSION_ACTION_TYPES);

export function isPossessionAction(e: ClassifiableEvent): boolean {
  return POSSESSION_ACTION_SET.has(e.event_type ?? "");
}

/**
 * Attacking actions: every on-ball action plus the shot family. Ordinary
 * passes are included on purpose — where a team plays its passes is part of
 * where it attacks; the map's own zone filters decide the area.
 */
export const ATTACKING_ACTION_TYPES = [
  ...POSSESSION_ACTION_TYPES,
  "shot",
  "goal",
  "penalty",
] as const;
const ATTACKING_ACTION_SET = new Set<string>(ATTACKING_ACTION_TYPES);

export function isAttackingAction(e: ClassifiableEvent): boolean {
  return ATTACKING_ACTION_SET.has(e.event_type ?? "");
}

/** The creative subset analysts look at on its own (chance creation). */
export const CREATIVE_ACTION_TYPES = [
  "pass_key",
  "cross",
  "through_ball",
  "dribble",
  "shot",
  "goal",
  "penalty",
] as const;
const CREATIVE_ACTION_SET = new Set<string>(CREATIVE_ACTION_TYPES);

export function isCreativeAction(e: ClassifiableEvent): boolean {
  return CREATIVE_ACTION_SET.has(e.event_type ?? "");
}
