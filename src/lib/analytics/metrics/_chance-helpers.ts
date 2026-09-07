// Chance-creation helpers. Uses the shot core event and possession chains
// from Football Context; the SCA/GCA "actions before shot" definition is a
// heuristic and every metric that consumes it must set meta.heuristic = true.

import type { AnalyticsContext, EventPair } from "../core/analytics-context";
import { buildPossessionAggregates, type PossessionAggregate } from "./_possession-helpers";
import { isGoalEvent, isShotAttempt } from "@/lib/matches/outcome-classification";

export function isShotPair(p: EventPair): boolean {
  return isShotAttempt(p.event);
}

export function isGoalPair(p: EventPair): boolean {
  return isShotPair(p) && isGoalEvent(p.event);
}

export function endsWithShot(agg: PossessionAggregate): boolean {
  const last = agg.pairs[agg.pairs.length - 1];
  return !!last && isShotPair(last);
}

export function endsWithGoal(agg: PossessionAggregate): boolean {
  const last = agg.pairs[agg.pairs.length - 1];
  return !!last && isGoalPair(last);
}

export function possessionsEndingWithShot(ctx: AnalyticsContext): PossessionAggregate[] {
  return buildPossessionAggregates(ctx).filter(endsWithShot);
}

// Reference window used by both SCA and GCA. Two actions before the shot,
// per StatsBomb's chance-creating action convention.
export const SCA_WINDOW = 2;

function actionsBeforeShot(agg: PossessionAggregate, window: number): EventPair[] {
  const n = agg.pairs.length;
  const out: EventPair[] = [];
  const start = Math.max(0, n - 1 - window);
  for (let i = start; i < n - 1; i++) out.push(agg.pairs[i]);
  return out;
}

export function shotCreatingActions(ctx: AnalyticsContext): EventPair[] {
  const out: EventPair[] = [];
  for (const agg of buildPossessionAggregates(ctx)) {
    if (!endsWithShot(agg)) continue;
    out.push(...actionsBeforeShot(agg, SCA_WINDOW));
  }
  return out;
}

export function goalCreatingActions(ctx: AnalyticsContext): EventPair[] {
  const out: EventPair[] = [];
  for (const agg of buildPossessionAggregates(ctx)) {
    if (!endsWithGoal(agg)) continue;
    out.push(...actionsBeforeShot(agg, SCA_WINDOW));
  }
  return out;
}
