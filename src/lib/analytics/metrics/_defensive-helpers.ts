// Shared predicates & type sets for defensive metrics. Consumed by every
// defensive/transition module — kept out of _helpers.ts because these are
// domain-specific (defensive taxonomy) rather than generic pass utilities.

import type { EventPair } from "../core/analytics-context";
import { isSuccess } from "./_helpers";

// Canonical defensive event taxonomy, aligned with the Phase 6A event schema.
export const DEFENSIVE_ACTION_TYPES = new Set<string>([
  "tackle",
  "interception",
  "clearance",
  "block",
  "duel",
  "aerial_duel",
  "turnover_won",
]);

export const DEFENSIVE_DUEL_TYPES = new Set<string>(["duel", "aerial_duel"]);

// Contest-style pressure proxy: attempts to dispute possession. Used because
// the current schema does not carry an explicit "pressure" verb.
export const PRESSURE_PROXY_TYPES = new Set<string>(["duel", "aerial_duel", "tackle"]);

export function isDefensiveAction(p: EventPair): boolean {
  return p.event.event_type != null && DEFENSIVE_ACTION_TYPES.has(p.event.event_type);
}

export function isTackle(p: EventPair): boolean {
  return p.event.event_type === "tackle";
}

export function isInterception(p: EventPair): boolean {
  return p.event.event_type === "interception";
}

// Recovery = ball recovered from opposition. Schema uses `turnover_won`.
export function isRecovery(p: EventPair): boolean {
  return p.event.event_type === "turnover_won";
}

export function isClearance(p: EventPair): boolean {
  return p.event.event_type === "clearance";
}

export function isBlock(p: EventPair): boolean {
  return p.event.event_type === "block";
}

export function isDefensiveDuel(p: EventPair): boolean {
  return p.event.event_type != null && DEFENSIVE_DUEL_TYPES.has(p.event.event_type);
}

export function isPressure(p: EventPair): boolean {
  return p.event.event_type != null && PRESSURE_PROXY_TYPES.has(p.event.event_type);
}

// A forced turnover is a defensive action that produced possession change:
// either a successful tackle or a straight ball recovery.
export function isForcedTurnover(p: EventPair): boolean {
  if (isRecovery(p)) return true;
  if (isTackle(p) && isSuccess(p.event.outcome)) return true;
  return false;
}
