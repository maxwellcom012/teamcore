// Transition detection. A transition is the moment possession changes hands.
// Our schema tracks only our team's events, so we infer transitions from
// possession chains and the boundary events (turnover_won / turnover_lost).
//
// - Attacking transition: our possession that BEGINS with a ball recovery
//   (`turnover_won`). Ball just won — team goes forward.
// - Defensive transition: our possession that ENDS with `turnover_lost`.
//   Ball just lost — team must recover shape.
//
// Counter-attack / fast-attack qualifiers are applied on top of attacking
// transitions using duration + entry thresholds shared here so every
// transition metric agrees on the definitions.

import type { EventPair } from "../core/analytics-context";
import type { AnalyticsContext } from "../core/analytics-context";
import { buildPossessionAggregates, type PossessionAggregate } from "./_possession-helpers";
import { isPassPair } from "./_helpers";

export const COUNTER_ATTACK_MAX_SECONDS = 15;
export const COUNTER_ATTACK_MAX_PASSES = 5;
export const FAST_ATTACK_MAX_SECONDS = 10;

export function isAttackingTransition(agg: PossessionAggregate): boolean {
  const first = agg.pairs[0];
  return first?.event.event_type === "turnover_won";
}

export function isDefensiveTransition(agg: PossessionAggregate): boolean {
  const last = agg.pairs[agg.pairs.length - 1];
  return last?.event.event_type === "turnover_lost";
}

export function getAttackingTransitions(ctx: AnalyticsContext): PossessionAggregate[] {
  return buildPossessionAggregates(ctx).filter(isAttackingTransition);
}

export function getDefensiveTransitions(ctx: AnalyticsContext): PossessionAggregate[] {
  return buildPossessionAggregates(ctx).filter(isDefensiveTransition);
}

export function isCounterAttack(agg: PossessionAggregate): boolean {
  if (!isAttackingTransition(agg)) return false;
  const dur = agg.durationSeconds;
  if (dur == null || dur > COUNTER_ATTACK_MAX_SECONDS) return false;
  if (agg.possession.passCount > COUNTER_ATTACK_MAX_PASSES) return false;
  return agg.possession.reachedPenaltyArea;
}

export function isFastAttack(agg: PossessionAggregate): boolean {
  if (!isAttackingTransition(agg)) return false;
  const dur = agg.durationSeconds;
  if (dur == null || dur > FAST_ATTACK_MAX_SECONDS) return false;
  return agg.possession.reachedFinalThird;
}

// Passes played inside attacking transitions — used by the transition_passes
// metric so it does not walk possessions again.
export function transitionPasses(agg: PossessionAggregate): EventPair[] {
  return agg.pairs.filter(isPassPair);
}
