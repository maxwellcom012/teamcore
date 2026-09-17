// Where "does this action need a receiver?" is decided — one place only.
//
// The event configuration owns the rule. Guided Sequence Mode adds one extra
// case: a passing-family action that keeps a chain alive must name who received
// the ball, otherwise the chain cannot continue honestly.

import { EVENT_DEF_MAP } from "./event-schema";

export const SEQUENCE_PASS_FAMILY = [
  "pass",
  "pass_key",
  "cross",
  "through_ball",
  "long_ball",
] as const;

/**
 * Restarts our own team plays: a delivery that reaches a teammate is a pass in
 * football terms, so it must name who received it — otherwise the possession
 * chain and the pass network silently break at every set piece.
 */
export const SET_PIECE_DELIVERY_TYPES = [
  "free_kick",
  "corner_won",
  "throw_in",
  "goal_kick",
] as const;

export function isSetPieceDelivery(eventType: string): boolean {
  return (SET_PIECE_DELIVERY_TYPES as readonly string[]).includes(eventType);
}

export function receiverRequired(
  eventType: string,
  sequenceMode?: boolean,
  outcome?: string | null,
): boolean {
  const def = EVENT_DEF_MAP[eventType];
  if (def?.needsReceiver) return true;
  const isPassFamily =
    (SEQUENCE_PASS_FAMILY as readonly string[]).includes(eventType) ||
    isSetPieceDelivery(eventType);
  if (!isPassFamily) return false;
  // A completed pass reached someone. Without that name the pass network, the
  // pass matrix and every chain built on it lose the link, so the receiver is
  // required for a successful pass whether or not a sequence is being built.
  if (outcome === "successful") return true;
  return !!sequenceMode;
}

/** Squad member matching a typed shirt number, excluding the actor. */
export function findByJersey<T extends { id: string; jersey_number?: number | null }>(
  roster: readonly T[],
  jersey: number,
  excludeId?: string | null,
): T | null {
  return roster.find((r) => r.jersey_number === jersey && r.id !== excludeId) ?? null;
}
