// Read-only view over Analytics results + Football Context that every
// intelligence rule receives. Rules never touch anything else.

import type { AnalyticsContext } from "@/lib/analytics/core/analytics-context";
import type { MetricResult } from "@/lib/analytics/core/metric-result";
import { readMetricValue, isHeuristicMetric } from "@/lib/analytics/core/metric-readers";

export interface MatchMetadata {
  matchId?: string;
  teamId?: string;
  opponentId?: string;
  competition?: string;
  season?: string;
  [key: string]: unknown;
}

export interface IntelligenceContext {
  analytics: AnalyticsContext;
  metrics: ReadonlyMap<string, MetricResult>;
  match: MatchMetadata;

  // Convenience readers — pure, side-effect free.
  get(metricId: string): MetricResult | undefined;
  value(metricId: string): number | undefined; // value ?? successRate ?? total
  has(metricId: string): boolean;
  isHeuristic(metricId: string): boolean;
}

// Pure factory. Builds an IntelligenceContext from precomputed analytics.
export function buildIntelligenceContext(input: {
  analytics: AnalyticsContext;
  metrics: MetricResult[];
  match?: MatchMetadata;
}): IntelligenceContext {
  const byId = new Map<string, MetricResult>();
  for (const m of input.metrics) byId.set(m.metricId, m);

  return {
    analytics: input.analytics,
    metrics: byId,
    match: input.match ?? {},
    get(id) {
      return byId.get(id);
    },
    has(id) {
      return byId.has(id);
    },
    value(id) {
      const m = byId.get(id);
      if (!m) return undefined;
      if (typeof m.value === "number" && Number.isFinite(m.value)) return m.value;
      if (typeof m.successRate === "number" && Number.isFinite(m.successRate)) return m.successRate;
      if (typeof m.total === "number" && Number.isFinite(m.total)) return m.total;
      return undefined;
    },
    isHeuristic(id) {
      const m = byId.get(id);
      return Boolean(m?.meta && (m.meta as Record<string, unknown>).heuristic);
    },
  };
}
