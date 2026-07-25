// Read-only view over Intelligence Findings + Metric Results + Match
// Metadata. Every insight rule receives this and touches nothing else.

import type { MetricResult } from "@/lib/analytics/core/metric-result";
import { readMetricValue, isHeuristicMetric } from "@/lib/analytics/core/metric-readers";
import type {
  IntelligenceFinding,
  IntelligenceCategory,
} from "@/lib/intelligence/core/intelligence-result";
import type { MatchMetadata } from "@/lib/intelligence/core/intelligence-context";

export type { MatchMetadata };

export interface InsightContext {
  findings: ReadonlyMap<string, IntelligenceFinding>;
  metrics: ReadonlyMap<string, MetricResult>;
  match: MatchMetadata;

  // Findings API — pure, side-effect free.
  getFinding(ruleId: string): IntelligenceFinding | undefined;
  hasFinding(ruleId: string): boolean;
  findingsByCategory(category: IntelligenceCategory): IntelligenceFinding[];
  confidenceOf(ruleId: string): number | undefined;    // 0..100

  // Metrics API — mirrors IntelligenceContext.value() semantics.
  getMetric(id: string): MetricResult | undefined;
  value(id: string): number | undefined;               // value ?? successRate ?? total
  hasMetric(id: string): boolean;
  isHeuristic(id: string): boolean;
}

export function buildInsightContext(input: {
  findings: IntelligenceFinding[];
  metrics: MetricResult[];
  match?: MatchMetadata;
}): InsightContext {
  const findingsById = new Map<string, IntelligenceFinding>();
  for (const f of input.findings) findingsById.set(f.id, f);

  const metricsById = new Map<string, MetricResult>();
  for (const m of input.metrics) metricsById.set(m.metricId, m);

  return {
    findings: findingsById,
    metrics: metricsById,
    match: input.match ?? {},

    getFinding(id) {
      return findingsById.get(id);
    },
    hasFinding(id) {
      return findingsById.has(id);
    },
    findingsByCategory(category) {
      const out: IntelligenceFinding[] = [];
      for (const f of findingsById.values()) {
        if (f.category === category) out.push(f);
      }
      return out;
    },
    confidenceOf(id) {
      const f = findingsById.get(id);
      return f?.confidence;
    },

    getMetric(id) {
      return metricsById.get(id);
    },
    hasMetric(id) {
      return metricsById.has(id);
    },
    value(id) {
      const m = metricsById.get(id);
      if (!m) return undefined;
      if (typeof m.value === "number" && Number.isFinite(m.value)) return m.value;
      if (typeof m.successRate === "number" && Number.isFinite(m.successRate)) return m.successRate;
      if (typeof m.total === "number" && Number.isFinite(m.total)) return m.total;
      return undefined;
    },
    isHeuristic(id) {
      const m = metricsById.get(id);
      return Boolean(m?.meta && (m.meta as Record<string, unknown>).heuristic);
    },
  };
}
