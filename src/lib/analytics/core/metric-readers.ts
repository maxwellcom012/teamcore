// Shared readers over MetricResult used by every downstream context
// (Intelligence, Coach Insights, Profile). Pure, deterministic, behavior
// identical to the previous per-context implementations. No new logic.

import type { MetricResult } from "./metric-result";

// Preferred scalar for a metric: value ?? successRate ?? total.
export function readMetricValue(m: MetricResult | undefined): number | undefined {
  if (!m) return undefined;
  if (typeof m.value === "number" && Number.isFinite(m.value)) return m.value;
  if (typeof m.successRate === "number" && Number.isFinite(m.successRate)) return m.successRate;
  if (typeof m.total === "number" && Number.isFinite(m.total)) return m.total;
  return undefined;
}

// True when the metric was flagged heuristic via meta.heuristic.
export function isHeuristicMetric(m: MetricResult | undefined): boolean {
  return Boolean(m?.meta && (m.meta as Record<string, unknown>).heuristic);
}
