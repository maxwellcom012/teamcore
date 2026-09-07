// Event semantics for the Own-Team Sequence Engine.
//
// The ONLY place that decides whether a tagged event starts, continues or
// terminates an own possession. Success / failure meaning always comes from
// the shared outcome-classification layer, and action families from the shared
// action taxonomy — this module never re-declares them.

import {
  isFailureOutcome,
  isGoalEvent,
  isSuccessOutcome,
} from "@/lib/matches/outcome-classification";
import { PASS_EVENT_TYPES } from "@/lib/matches/action-taxonomy";
import type { SequenceEndReason, SequenceInputEvent, SequenceStartReason } from "./sequence-types";

const PASS_SET = new Set<string>(PASS_EVENT_TYPES);

/** Restarts our team takes — a restart is NOT a loss of possession. */
export const RESTART_START_TYPES = ["goal_kick", "throw_in", "corner_won", "foul_won"] as const;
const RESTART_SET = new Set<string>(RESTART_START_TYPES);

/** Explicit regains — the only defensive events that establish possession. */
export const REGAIN_START_TYPES = ["turnover_won", "interception"] as const;
const REGAIN_SET = new Set<string>(REGAIN_START_TYPES);

/**
 * Events that never change possession on their own. Winning a duel, clearing
 * or blocking does not prove the team kept the ball, so inferring a possession
 * change from them would invent data.
 */
export const NON_BOUNDARY_TYPES = [
  "clearance",
  "block",
  "duel",
  "aerial_duel",
  "chance_created",
  "assist",
  "note",
  "substitution",
  "substitution_in",
  "substitution_out",
  "yellow_card",
  "red_card",
  "second_yellow",
  "possession_start",
  "possession_end",
] as const;
const NON_BOUNDARY_SET = new Set<string>(NON_BOUNDARY_TYPES);

export function isOwnSide(e: SequenceInputEvent, ownSide = "own"): boolean {
  return (e.side ?? ownSide) === ownSide;
}

export function isPassType(e: SequenceInputEvent): boolean {
  return PASS_SET.has(e.event_type ?? "");
}

/** Actions performed with the ball at our team's feet. */
export function isOwnOnBallAction(e: SequenceInputEvent): boolean {
  const t = e.event_type ?? "";
  if (PASS_SET.has(t)) return true;
  return (
    t === "dribble" ||
    t === "shot" ||
    t === "goal" ||
    t === "penalty" ||
    RESTART_SET.has(t)
  );
}

export function isRegainEvent(e: SequenceInputEvent): boolean {
  const t = e.event_type ?? "";
  if (REGAIN_SET.has(t)) return true;
  // A tackle only regains the ball when its recorded result says it was won.
  return t === "tackle" && isSuccessOutcome(e);
}

export function isRestartEvent(e: SequenceInputEvent): boolean {
  return RESTART_SET.has(e.event_type ?? "");
}

/**
 * Start reason for an event, or null when the event cannot begin a possession.
 * `save` is special-cased by the reconstructor: it only starts a sequence when
 * a valid own on-ball action follows it.
 */
export function startReasonFor(e: SequenceInputEvent): SequenceStartReason | null {
  const t = e.event_type ?? "";
  if (t === "turnover_won") return "turnover_won";
  if (t === "interception") return "interception";
  if (t === "tackle" && isSuccessOutcome(e)) return "tackle_won";
  if (t === "save" && isSuccessOutcome(e)) return "save";
  if (t === "claim") return "claim";
  if (t === "goal_kick") return "goal_kick";
  if (t === "throw_in") return "throw_in";
  if (t === "corner_won") return "corner_won";
  if (t === "foul_won") return "foul_won";
  return null;
}

/** A save/claim needs a following own action before we call it possession. */
export function requiresFollowUp(e: SequenceInputEvent): boolean {
  const t = e.event_type ?? "";
  return t === "save" || t === "claim";
}

/**
 * Termination reason, or null when the event does not end the possession.
 * Unsuccessful on-ball actions end it; undecided (untagged) results do not,
 * because guessing a loss would fabricate a turnover.
 */
export function endReasonFor(e: SequenceInputEvent): SequenceEndReason | null {
  const t = e.event_type ?? "";
  if (t === "turnover_lost") return "turnover_lost";
  if (t === "offside") return "offside";
  if (t === "foul_committed") return "foul_committed";
  if (t === "corner_conceded") return "corner_conceded";
  if (t === "goal") return "goal";
  if (t === "penalty") return isGoalEvent(e) ? "goal" : "penalty";
  if (t === "shot") return isGoalEvent(e) ? "goal" : "shot";
  if ((PASS_SET.has(t) || t === "dribble") && isFailureOutcome(e)) {
    return "unsuccessful_action";
  }
  return null;
}

export function isNonBoundaryEvent(e: SequenceInputEvent): boolean {
  return NON_BOUNDARY_SET.has(e.event_type ?? "");
}

/** Negative terminations, used by the outcome model. */
export function isNegativeEndReason(reason: SequenceEndReason): boolean {
  return (
    reason === "turnover_lost" ||
    reason === "unsuccessful_action" ||
    reason === "offside" ||
    reason === "foul_committed" ||
    reason === "corner_conceded"
  );
}
