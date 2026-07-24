// Shared helpers used by metric modules. Kept intentionally tiny — metrics
// should be single-purpose and rely on Football Context for tactical facts.

import type { AnalyticsContext, EventPair } from "../core/analytics-context";
import type { MetricBreakdown, MetricResult, MetricCategory } from "../core/metric-result";

export function isPassType(type?: string): boolean {
  return type === "pass" || type === "pass_key" || type === "cross" ||
         type === "through_ball" || type === "long_ball";
}

export function isSuccess(outcome?: string): boolean {
  return outcome === "successful";
}

export function isFailure(outcome?: string): boolean {
  return outcome === "unsuccessful";
}

export interface CountByOutcome {
  total: number;
  successful: number;
  unsuccessful: number;
}

export function countByOutcome(pairs: EventPair[]): CountByOutcome {
  let total = 0, successful = 0, unsuccessful = 0;
  for (const p of pairs) {
    total++;
    if (isSuccess(p.event.outcome)) successful++;
    else if (isFailure(p.event.outcome)) unsuccessful++;
  }
  return { total, successful, unsuccessful };
}

export function groupByPlayer(pairs: EventPair[]): MetricBreakdown[] {
  const map = new Map<string, MetricBreakdown>();
  for (const { event } of pairs) {
    const key = event.player_id ?? "unknown";
    const row = map.get(key) ?? { key, total: 0, successful: 0, unsuccessful: 0 };
    row.total++;
    if (isSuccess(event.outcome)) row.successful = (row.successful ?? 0) + 1;
    else if (isFailure(event.outcome)) row.unsuccessful = (row.unsuccessful ?? 0) + 1;
    map.set(key, row);
  }
  return Array.from(map.values());
}

export function makeCountResult(
  metricId: string,
  label: string,
  category: MetricCategory,
  pairs: EventPair[],
): MetricResult {
  const { total, successful, unsuccessful } = countByOutcome(pairs);
  const successRate = successful + unsuccessful > 0
    ? successful / (successful + unsuccessful)
    : undefined;
  return {
    metricId,
    label,
    category,
    total,
    successful,
    unsuccessful,
    successRate,
    breakdownByPlayer: groupByPlayer(pairs),
  };
}

export function filterPairs(
  ctx: AnalyticsContext,
  predicate: (p: EventPair) => boolean,
): EventPair[] {
  return ctx.pairs.filter(predicate);
}
