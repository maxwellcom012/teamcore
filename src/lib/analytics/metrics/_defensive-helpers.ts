// Defensive predicates for the analytics metrics.
//
// Nothing about "what counts as a defensive action / a recovery" is defined
// here any more: the families, the success meaning and the de-duplication of a
// regain tagged twice (a won tackle plus a `turnover_won` for the same moment)
// all come from the shared taxonomy, so Match, Team, Player, Report and the
// visualization always report the same number for the same events.

import {
  DEFENSIVE_ACTION_TYPES as SHARED_DEFENSIVE_ACTION_TYPES,
  isBallRecovery,
  isDefensiveAction as isSharedDefensiveAction,
  resolveRecoveries,
} from "@/lib/matches/action-taxonomy";
import type { AnalyticsContext, EventPair } from "../core/analytics-context";

export const DEFENSIVE_ACTION_TYPES = new Set<string>(SHARED_DEFENSIVE_ACTION_TYPES);

export const DEFENSIVE_DUEL_TYPES = new Set<string>(["duel", "aerial_duel"]);

// Contest-style pressure proxy: attempts to dispute possession. Used because
// the current schema does not carry an explicit "pressure" verb.
export const PRESSURE_PROXY_TYPES = new Set<string>(["duel", "aerial_duel", "tackle"]);

export function isDefensiveAction(p: EventPair): boolean {
  return isSharedDefensiveAction(p.event);
}

export function isTackle(p: EventPair): boolean {
  return p.event.event_type === "tackle";
}

export function isInterception(p: EventPair): boolean {
  return p.event.event_type === "interception";
}

/**
 * Regaining the ball, using the shared definition: an interception, a tagged
 * `turnover_won`, or a tackle whose result says the ball was won.
 * NOTE: this is the per-event test. Counting metrics must use
 * `recoveryPairs(ctx)` so the same regain tagged twice counts once.
 */
export function isRecovery(p: EventPair): boolean {
  return isBallRecovery(p.event);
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

/**
 * One pair per regain. A successful tackle and a `turnover_won` describing the
 * same moment collapse into a single row through the shared resolver — stored
 * events are never touched, only the read.
 */
export function recoveryPairs(ctx: AnalyticsContext): EventPair[] {
  const kept = resolveRecoveries(
    ctx.pairs.map((p) => ({
      id: p.event.id,
      event_type: p.event.event_type,
      outcome: p.event.outcome,
      player_id: p.event.player_id ?? null,
      minute: p.event.minute ?? null,
      second: p.event.second ?? null,
    })),
  );
  const ids = new Set(kept.map((e) => e.id));
  return ctx.pairs.filter((p) => ids.has(p.event.id));
}

/**
 * Defensive actions, de-duplicated the same way: a won tackle paired with its
 * `turnover_won` row is one action, not two.
 */
export function defensiveActionPairs(ctx: AnalyticsContext): EventPair[] {
  const recoveries = new Set(recoveryPairs(ctx).map((p) => p.event.id));
  return ctx.pairs.filter((p) => {
    if (!isDefensiveAction(p)) return false;
    // A recovery-family row survives only when the resolver kept it.
    if (isRecovery(p)) return recoveries.has(p.event.id);
    return true;
  });
}

// A forced turnover is a defensive action that produced possession change —
// the shared recovery definition, de-duplicated.
export function isForcedTurnover(p: EventPair): boolean {
  return isRecovery(p);
}
