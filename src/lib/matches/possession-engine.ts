import type { MatchEventType, MatchOutcome, PossessionPhase } from "./event-schema";
import { isSuccessOutcome } from "./outcome-classification";
import { RECOVERY_EVENT_TYPES } from "./action-taxonomy";

export type PossessionTeam = "own" | "opponent" | "contested";

export interface PossessionSnapshot {
  id: string;
  index: number; // #1, #2, ...
  team: PossessionTeam;
  phase: PossessionPhase;
  eventCount: number;
}

export interface Suggestion {
  team: PossessionTeam;
  phase: PossessionPhase;
  reason: string;
}

// Analyse an event to decide whether a NEW possession should start.
// Returns null when current possession should continue.
export function suggestPossessionChange(params: {
  eventType: MatchEventType;
  outcome: MatchOutcome;
  actorSide: PossessionTeam; // team of the player performing the event
  currentTeam: PossessionTeam;
}): Suggestion | null {
  const { eventType, outcome, actorSide, currentTeam } = params;

  // Set pieces always start a new possession, side determined by taker.
  const setPieces: MatchEventType[] = ["goal_kick", "throw_in", "corner_won", "corner_conceded"];
  if (setPieces.includes(eventType)) {
    const team: PossessionTeam =
      eventType === "corner_conceded" ? (actorSide === "own" ? "opponent" : "own") : actorSide;
    return { team, phase: "set_piece", reason: `Set piece (${eventType.replace("_", " ")})` };
  }

  // Ball recovery / interception flips ownership to the actor's side.
  // Recovery family comes from the shared action taxonomy.
  const recovery = RECOVERY_EVENT_TYPES as readonly string[];
  if (recovery.includes(eventType) && actorSide !== currentTeam) {
    return { team: actorSide, phase: "transition_off", reason: "Ball won" };
  }

  // Successful tackle by opposite side.
  if (
    eventType === "tackle" &&
    isSuccessOutcome({ event_type: eventType, outcome }) &&
    actorSide !== currentTeam
  ) {
    return { team: actorSide, phase: "transition_off", reason: "Tackle won" };
  }

  // Turnover lost by current team.
  if (eventType === "turnover_lost" && actorSide === currentTeam) {
    return {
      team: actorSide === "own" ? "opponent" : "own",
      phase: "transition_def",
      reason: "Turnover lost",
    };
  }

  // Goal always ends the possession, next possession = kickoff for opponent.
  if (eventType === "goal") {
    return {
      team: actorSide === "own" ? "opponent" : "own",
      phase: "build_up",
      reason: "Kick-off after goal",
    };
  }

  return null;
}

// Suggest a phase transition WITHIN the same possession (no team change).
// Pitch progression heuristic based on end coordinate x (0-100, own goal at 0).
export function suggestPhase(params: { team: PossessionTeam; x?: number }): PossessionPhase | null {
  const { team, x } = params;
  if (x == null) return null;
  // Normalise so "attacking direction" is always toward x=100 in the mental model.
  const attackingX = team === "own" ? x : 100 - x;
  if (attackingX < 33) return "build_up";
  if (attackingX < 66) return "progression";
  return "final_third";
}
