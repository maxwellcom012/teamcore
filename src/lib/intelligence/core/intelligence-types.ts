// Rule definition + evaluation context for the Football Intelligence Engine.

import type { AnalyticsContext } from "@/lib/analytics/core/analytics-context";
import type { MetricResult } from "@/lib/analytics/core/metric-result";
import type {
  IntelligenceCategory,
  IntelligenceFinding,
} from "./intelligence-result";

// A read-only view over runEngine() results, indexed by metric id. Rules
// receive this alongside the AnalyticsContext and never touch anything else.
export interface IntelligenceContext {
  analytics: AnalyticsContext;
  metrics: ReadonlyMap<string, MetricResult>;

  // Convenience readers — pure, side-effect free.
  get(metricId: string): MetricResult | undefined;
  value(metricId: string): number | undefined; // value ?? successRate ?? total
  isHeuristic(metricId: string): boolean;
}

export type IntelligencePriority = number; // lower = earlier

export interface IntelligenceRuleDefinition {
  id: string;
  category: IntelligenceCategory;
  priority?: IntelligencePriority;
  description?: string;
  // Optional list of metrics this rule reads. Purely descriptive — the engine
  // does not use it to gate evaluation, but tooling can display it.
  requires?: string[];
  evaluate: (ctx: IntelligenceContext) => IntelligenceFinding | IntelligenceFinding[] | null | undefined;
}
