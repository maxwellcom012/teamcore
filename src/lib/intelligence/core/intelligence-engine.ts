// Football Intelligence Engine — Phase 6E.1
//
// Sits above the Analytics Engine. Consumes only:
//   - AnalyticsContext
//   - MetricResult[] produced by the analytics engine
//   - Optional match metadata
//
// Executes every registered rule and returns their findings. Pure,
// deterministic, no I/O, no LLM, no UI.

import {
  buildAnalyticsContext,
  runMetrics,
  type EngineInput,
} from "@/lib/analytics/core/analytics-engine";
import type { AnalyticsContext } from "@/lib/analytics/core/analytics-context";
import type { MetricResult } from "@/lib/analytics/core/metric-result";
import { listIntelligence } from "./intelligence-registry";
import {
  buildIntelligenceContext,
  type IntelligenceContext,
  type MatchMetadata,
} from "./intelligence-context";
import type { IntelligenceFinding } from "./intelligence-result";

export interface IntelligenceEngineInput {
  analytics: AnalyticsContext;
  metrics: MetricResult[];
  match?: MatchMetadata;
}

export interface IntelligenceRunResult {
  findings: IntelligenceFinding[];
  evaluatedRules: number;
  emittedRules: number;
}

function evaluateRule(
  rule: ReturnType<typeof listIntelligence>[number],
  ctx: IntelligenceContext,
): IntelligenceFinding | null {
  try {
    return rule.evaluate(ctx) ?? null;
  } catch {
    return null; // rule failures must never crash the engine
  }
}

// Run every registered rule against pre-computed analytics.
export function runIntelligence(input: IntelligenceEngineInput): IntelligenceRunResult {
  const ctx = buildIntelligenceContext(input);
  const rules = listIntelligence();
  const findings: IntelligenceFinding[] = [];
  let emitted = 0;
  for (const rule of rules) {
    const finding = evaluateRule(rule, ctx);
    if (finding) {
      findings.push(finding);
      emitted++;
    }
  }
  return { findings, evaluatedRules: rules.length, emittedRules: emitted };
}

// One-shot convenience — runs the analytics engine, then the intelligence
// engine. Mirrors runEngine() from analytics.
export function runEngine(
  input: EngineInput,
  options?: { metricIds?: string[]; match?: MatchMetadata },
): IntelligenceRunResult {
  const analytics = buildAnalyticsContext(input);
  const metrics = runMetrics(analytics, options?.metricIds);
  return runIntelligence({ analytics, metrics, match: options?.match });
}

// Ensure built-in rules self-register on deep imports.
import "../rules";
