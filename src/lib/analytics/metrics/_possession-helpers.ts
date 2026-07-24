// Possession-level utilities used by possession & transition metrics. Adds
// timing derived from raw event clocks so metrics do not touch minute/second.

import type { EventPair } from "../core/analytics-context";
import type { AnalyticsContext } from "../core/analytics-context";
import type { PossessionContext } from "@/lib/football-context";
import { eventTimeSeconds, pairsByPossession } from "./_helpers";

// Duration of a possession in seconds, using first vs last event's clock.
// Null when we cannot determine it (missing minute on either end).
export function possessionDurationSeconds(pairs: EventPair[]): number | null {
  if (pairs.length === 0) return null;
  const first = eventTimeSeconds(pairs[0].event);
  const last = eventTimeSeconds(pairs[pairs.length - 1].event);
  if (first == null || last == null) return null;
  return Math.max(0, last - first);
}

// Convenience aggregate combining possession contexts with their ordered
// event pairs so every possession-aware metric shares one traversal.
export interface PossessionAggregate {
  possession: PossessionContext;
  pairs: EventPair[];
  durationSeconds: number | null;
}

export function buildPossessionAggregates(ctx: AnalyticsContext): PossessionAggregate[] {
  const chains = pairsByPossession(ctx);
  const out: PossessionAggregate[] = [];
  for (const poss of ctx.possessions) {
    const pairs = chains.get(poss.possessionId) ?? [];
    out.push({ possession: poss, pairs, durationSeconds: possessionDurationSeconds(pairs) });
  }
  return out;
}

// A possession is considered "successful" if it reached the final third —
// the same criterion used by build-up analytics for consistency.
export function isPossessionSuccessful(p: PossessionContext): boolean {
  return p.reachedFinalThird;
}

// Half classification for a possession, using its first event's start half.
export function startedInOpponentHalf(p: PossessionAggregate): boolean {
  return p.pairs[0]?.context.startHalf === "attacking";
}

export function startedInOwnHalf(p: PossessionAggregate): boolean {
  return p.pairs[0]?.context.startHalf === "defensive";
}
