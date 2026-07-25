// Read-only view over Coach Insights + Intelligence Findings + Metric
// Results + Match Metadata. Every profile rule receives this and touches
// nothing else.

import type { MetricResult } from "@/lib/analytics/core/metric-result";
import { readMetricValue, isHeuristicMetric } from "@/lib/analytics/core/metric-readers";
import type {
  IntelligenceFinding,
  IntelligenceCategory,
} from "@/lib/intelligence/core/intelligence-result";
import type { MatchMetadata } from "@/lib/intelligence/core/intelligence-context";
import type { CoachInsight } from "@/lib/coach-insights/core/insight-result";

export type { MatchMetadata };

export interface ProfileContext {
  insights: ReadonlyMap<string, CoachInsight>;
  findings: ReadonlyMap<string, IntelligenceFinding>;
  metrics: ReadonlyMap<string, MetricResult>;
  match: MatchMetadata;

  // Insights API — pure, side-effect free.
  getInsight(id: string): CoachInsight | undefined;
  hasInsight(id: string): boolean;
  insightConfidence(id: string): number | undefined;

  // Findings API.
  getFinding(ruleId: string): IntelligenceFinding | undefined;
  hasFinding(ruleId: string): boolean;
  findingsByCategory(category: IntelligenceCategory): IntelligenceFinding[];
  confidenceOf(ruleId: string): number | undefined; // 0..100

  // Metrics API — mirrors IntelligenceContext.value() semantics.
  getMetric(id: string): MetricResult | undefined;
  value(id: string): number | undefined;
  hasMetric(id: string): boolean;
  isHeuristic(id: string): boolean;
}

export function buildProfileContext(input: {
  insights: CoachInsight[];
  findings: IntelligenceFinding[];
  metrics: MetricResult[];
  match?: MatchMetadata;
}): ProfileContext {
  const insightsById = new Map<string, CoachInsight>();
  for (const i of input.insights) insightsById.set(i.id, i);

  const findingsById = new Map<string, IntelligenceFinding>();
  for (const f of input.findings) findingsById.set(f.id, f);

  const metricsById = new Map<string, MetricResult>();
  for (const m of input.metrics) metricsById.set(m.metricId, m);

  return {
    insights: insightsById,
    findings: findingsById,
    metrics: metricsById,
    match: input.match ?? {},

    getInsight(id) {
      return insightsById.get(id);
    },
    hasInsight(id) {
      return insightsById.has(id);
    },
    insightConfidence(id) {
      return insightsById.get(id)?.confidence;
    },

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
      return findingsById.get(id)?.confidence;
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
