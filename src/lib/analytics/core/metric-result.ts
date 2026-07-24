// Shape of a single analytics result. Every metric returns this — analytics
// consumers (future dashboards, reports, AI) know how to render any metric
// without knowing what the metric measures.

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

export interface MetricResult {
  metricId: string;
  label: string;
  category: MetricCategory;

  total: number;
  successful?: number;
  unsuccessful?: number;
  value?: number;              // continuous scalar when applicable
  successRate?: number;        // 0..1

  breakdownByPlayer?: MetricBreakdown[];
  breakdownByZone?: MetricBreakdown[];
  breakdownByPossession?: MetricBreakdown[];

  meta?: Record<string, unknown>;
}
