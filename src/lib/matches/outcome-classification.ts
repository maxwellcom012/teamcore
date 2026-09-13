// Analytics classification layer for event results.
//
// Football events do NOT share one outcome taxonomy. A pass is successful or
// unsuccessful; a shot is a goal, on target, off target or blocked; an
// interception has no result at all. Analytics must therefore never read the
// raw `outcome` string and assume "successful === good".
//
// Every metric asks this module what a recorded result MEANS:
//
//   classifyOutcome("shot", "on_target") -> { countsAsAttempt, countsAsOnTarget, ... }
//
// Resolution order:
//   1. The configured taxonomy (match_event_outcome_options → EventDef), which
//      is administrator-owned and keyed by the stable outcome key.
//   2. A built-in legacy map for historical values whose meaning is verified.
//   3. A built-in generic vocabulary (successful / unsuccessful / neutral / …).
//   4. Unknown — counted as an attempt, but never assigned a football meaning.
//
// Labels may be renamed freely: nothing here depends on the display label.

import { EVENT_DEF_MAP } from "./event-schema";

export interface OutcomeClassification {
  countsAsAttempt: boolean;
  countsAsSuccess: boolean;
  countsAsFailure: boolean;
  countsAsGoal: boolean;
  countsAsOnTarget: boolean;
  countsAsBlocked: boolean;
  /** false when the recorded value has no verified football meaning. */
  known: boolean;
  /** true for values kept only so historical events stay readable. */
  legacy: boolean;
}

export const UNKNOWN_CLASSIFICATION: OutcomeClassification = {
  countsAsAttempt: true,
  countsAsSuccess: false,
  countsAsFailure: false,
  countsAsGoal: false,
  countsAsOnTarget: false,
  countsAsBlocked: false,
  known: false,
  legacy: false,
};

export function makeClassification(patch: Partial<OutcomeClassification>): OutcomeClassification {
  return { ...UNKNOWN_CLASSIFICATION, known: true, ...patch };
}

/** Built-in meaning of well-known outcome keys, used when nothing is configured. */
const GENERIC: Record<string, OutcomeClassification> = {
  successful: makeClassification({ countsAsSuccess: true }),
  unsuccessful: makeClassification({ countsAsFailure: true }),
  // "Recorded" — the event happening is the whole fact (interception, clearance…).
  neutral: makeClassification({}),
  goal: makeClassification({ countsAsSuccess: true, countsAsGoal: true, countsAsOnTarget: true }),
  on_target: makeClassification({ countsAsSuccess: true, countsAsOnTarget: true }),
  saved: makeClassification({ countsAsOnTarget: true }),
  off_target: makeClassification({ countsAsFailure: true }),
  wide: makeClassification({ countsAsFailure: true }),
  post: makeClassification({ countsAsFailure: true }),
  blocked: makeClassification({ countsAsFailure: true, countsAsBlocked: true }),
  won: makeClassification({ countsAsSuccess: true }),
  lost: makeClassification({ countsAsFailure: true }),
};

/**
 * Historical values whose football meaning is verified from how the app has
 * always displayed them. Shot `successful` was rendered as "On target" and
 * `unsuccessful` as "Off target" since the tagging engine shipped, so those
 * two are safe. Shot `neutral` was never a football result — it stays unknown
 * and is never guessed into on/off target.
 */
const LEGACY: Record<string, Record<string, OutcomeClassification>> = {
  shot: {
    successful: makeClassification({
      countsAsSuccess: true,
      countsAsOnTarget: true,
      legacy: true,
    }),
    unsuccessful: makeClassification({ countsAsFailure: true, legacy: true }),
    neutral: { ...UNKNOWN_CLASSIFICATION, legacy: true },
  },
  // A converted penalty is a scored shot: `successful` on a penalty has always
  // meant the ball went in, so it counts as a goal and as on target. A missed
  // penalty is a failed attempt; `neutral` stays unknown and is never guessed.
  penalty: {
    successful: makeClassification({
      countsAsSuccess: true,
      countsAsGoal: true,
      countsAsOnTarget: true,
      legacy: true,
    }),
    unsuccessful: makeClassification({ countsAsFailure: true, legacy: true }),
    neutral: { ...UNKNOWN_CLASSIFICATION, legacy: true },
  },
};

export function classifyOutcome(
  eventType: string | undefined,
  outcome: string | null | undefined,
): OutcomeClassification {
  if (!eventType) return UNKNOWN_CLASSIFICATION;
  const value = outcome ?? "";
  const configured = EVENT_DEF_MAP[eventType]?.outcomeClassifications?.[value];
  if (configured) return configured;
  const legacy = LEGACY[eventType]?.[value];
  if (legacy) return legacy;
  const generic = GENERIC[value];
  if (generic) return generic;
  return UNKNOWN_CLASSIFICATION;
}

// ---------------------------------------------------------------------------
// Family helpers — the only place metrics should ask "was this good?"
// ---------------------------------------------------------------------------

export interface ClassifiableEvent {
  /** Optional so analytics rows with an unset type still classify as unknown. */
  event_type?: string | undefined;
  outcome?: string | null;
}

/** Shot-family event types. `own_goal` is deliberately excluded. */
export const SHOT_EVENT_TYPES = ["shot", "goal", "penalty"] as const;
const SHOT_SET = new Set<string>(SHOT_EVENT_TYPES);

/** Every shot-family row counts once towards Total Shots. */
export function isShotAttempt(e: ClassifiableEvent): boolean {
  return SHOT_SET.has(e.event_type ?? "");
}

/** A standalone `goal` event is a scored shot even without a result value. */
export function isGoalEvent(e: ClassifiableEvent): boolean {
  return e.event_type === "goal" || classifyOutcome(e.event_type, e.outcome).countsAsGoal;
}

export function isShotOnTarget(e: ClassifiableEvent): boolean {
  if (!isShotAttempt(e)) return false;
  if (e.event_type === "goal") return true;
  return classifyOutcome(e.event_type, e.outcome).countsAsOnTarget;
}

export function isShotBlocked(e: ClassifiableEvent): boolean {
  return isShotAttempt(e) && classifyOutcome(e.event_type, e.outcome).countsAsBlocked;
}

/** Shots whose result carries a verified football meaning. */
export function isShotOutcomeKnown(e: ClassifiableEvent): boolean {
  if (!isShotAttempt(e)) return false;
  if (e.event_type === "goal") return true;
  return classifyOutcome(e.event_type, e.outcome).known;
}

export interface ShotTotals {
  attempts: number;
  goals: number;
  onTarget: number;
  offTarget: number;
  blocked: number;
  /** Shots with a verified result — the accuracy denominator. */
  known: number;
  /** Legacy or unmapped results, reported instead of being guessed. */
  unknown: number;
  /** Shots on target / known shots × 100, or null when nothing is reliable. */
  accuracy: number | null;
}

export function shotTotals(events: ClassifiableEvent[]): ShotTotals {
  let attempts = 0,
    goals = 0,
    onTarget = 0,
    blocked = 0,
    known = 0;
  for (const e of events) {
    if (!isShotAttempt(e)) continue;
    attempts++;
    if (isGoalEvent(e)) goals++;
    if (isShotOnTarget(e)) onTarget++;
    if (isShotBlocked(e)) blocked++;
    if (isShotOutcomeKnown(e)) known++;
  }
  const unknown = attempts - known;
  return {
    attempts,
    goals,
    onTarget,
    offTarget: known - onTarget - blocked > 0 ? known - onTarget - blocked : 0,
    blocked,
    known,
    unknown,
    accuracy: known > 0 ? (onTarget / known) * 100 : null,
  };
}

/** Generic success/failure for non-shot families, via the configured taxonomy. */
export function isSuccessOutcome(e: ClassifiableEvent): boolean {
  return classifyOutcome(e.event_type, e.outcome).countsAsSuccess;
}

export function isFailureOutcome(e: ClassifiableEvent): boolean {
  return classifyOutcome(e.event_type, e.outcome).countsAsFailure;
}
