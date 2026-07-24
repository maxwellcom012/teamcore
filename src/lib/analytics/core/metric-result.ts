// Shape of a single analytics result. Every metric returns this — analytics
// consumers (future dashboards, reports, AI) know how to render any metric
// without knowing what the metric measures.

import type { MetricScope } from "./metric-scope";

export type MetricCategory =
  | "passing"
  | "attacking"
  | "defensive"
  | "possession"
  | "carrying"
  | "set_pieces"
  | "other";

export interface MetricBreakdown {
  key: string;        // e.g. player id, third id, zone id, minute bucket
  label?: string;
  total: number;
  successful?: number;
  unsuccessful?: number;
  value?: number;     // for continuous metrics (e.g. total distance gain)
}

// A scoped slice of a metric — same shape as the aggregate MetricResult body,
// tagged with the scope it represents. Enables one metric implementation to
// emit per-player / per-unit / per-possession results without a new type.
export interface ScopedMetricResult {
  scope: MetricScope;
  total: number;
  successful?: number;
  unsuccessful?: number;
  value?: number;
  successRate?: number;
  breakdownByPlayer?: MetricBreakdown[];
  breakdownByZone?: MetricBreakdown[];
  breakdownByPossession?: MetricBreakdown[];
  meta?: Record<string, unknown>;
}

export interface MetricResult {
  metricId: string;
  label: string;
  category: MetricCategory;

  // Aggregate scope for this result. When omitted, consumers default to MATCH.
  // Existing metrics continue to populate the fields below exactly as before.
  scope?: MetricScope;

  total: number;
  successful?: number;
  unsuccessful?: number;
  value?: number;              // continuous scalar when applicable
  successRate?: number;        // 0..1

  breakdownByPlayer?: MetricBreakdown[];
  breakdownByZone?: MetricBreakdown[];
  breakdownByPossession?: MetricBreakdown[];

  // Optional per-scope slices. Future metrics or wrappers may populate this
  // to expose the same measurement across TEAM / PLAYER / UNIT / POSSESSION
  // without changing the metric contract.
  scopes?: ScopedMetricResult[];

  meta?: Record<string, unknown>;
}
