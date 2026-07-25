// Coach Insights Engine — Phase 6E.2
//
// Sits above the Intelligence Engine. Consumes only:
//   - IntelligenceFinding[]
//   - MetricResult[]
//   - Optional MatchMetadata
//
// Executes every registered rule and returns their insights. Pure,
// deterministic, no I/O, no LLM, no UI.

import type { MetricResult } from "@/lib/analytics/core/metric-result";
import type { IntelligenceFinding } from "@/lib/intelligence/core/intelligence-result";
import {
  runEngine as runIntelligenceEngine,
  type MatchMetadata,
} from "@/lib/intelligence/core";
import {
  buildAnalyticsContext,
  runMetrics,
  type EngineInput,
} from "@/lib/analytics/core/analytics-engine";
import { runIntelligence } from "@/lib/intelligence/core/intelligence-engine";
import { listInsights } from "./insight-registry";
import {
  buildInsightContext,
  type InsightContext,
} from "./insight-context";
import type { CoachInsight } from "./insight-result";

export interface InsightEngineInput {
  findings: IntelligenceFinding[];
  metrics: MetricResult[];
  match?: MatchMetadata;
}

export interface InsightRunResult {
  insights: CoachInsight[];
  evaluatedRules: number;
  emittedRules: number;
}

function evaluateRule(
  rule: ReturnType<typeof listInsights>[number],
  ctx: InsightContext,
): CoachInsight | null {
  try {
    return rule.evaluate(ctx) ?? null;
  } catch {
    return null; // rule failures must never crash the engine
  }
}

// Run every registered coach-insight rule against pre-computed findings.
export function runCoachInsights(input: InsightEngineInput): InsightRunResult {
  const ctx = buildInsightContext(input);
  const rules = listInsights();
  const insights: CoachInsight[] = [];
  let emitted = 0;
  for (const rule of rules) {
    const insight = evaluateRule(rule, ctx);
    if (insight) {
      insights.push(insight);
      emitted++;
    }
  }
  return { insights, evaluatedRules: rules.length, emittedRules: emitted };
}

// One-shot convenience — runs analytics → intelligence → coach insights.
// Provided for parity with runEngine() in the analytics and intelligence
// layers. No new statistics are computed here.
export function runEngine(
  input: EngineInput,
  options?: { metricIds?: string[]; match?: MatchMetadata },
): InsightRunResult {
  const analytics = buildAnalyticsContext(input);
  const metrics = runMetrics(analytics, options?.metricIds);
  const intel = runIntelligence({ analytics, metrics, match: options?.match });
  return runCoachInsights({
    findings: intel.findings,
    metrics,
    match: options?.match,
  });
}

// Re-exported so callers can compose the full pipeline manually if desired.
export { runIntelligenceEngine };

// Ensure built-in coach-insight rules self-register on deep imports.
import "../rules";
