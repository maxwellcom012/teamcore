// Football Intelligence Engine — Phase 6E.1
//
// Sits above the Analytics Engine. Consumes only:
//   - AnalyticsContext
//   - MetricResult[] produced by runEngine()
//
// Executes every registered rule against that data. Pure, deterministic,
// no I/O, no LLM, no UI. Rules self-register via the intelligence registry.

import {
  buildAnalyticsContext,
  runMetrics,
  type EngineInput,
} from "@/lib/analytics/core/analytics-engine";
import type { AnalyticsContext } from "@/lib/analytics/core/analytics-context";
import type { MetricResult } from "@/lib/analytics/core/metric-result";
import { listIntelligenceRules } from "./intelligence-registry";
import type {
  IntelligenceContext,
  IntelligenceRuleDefinition,
} from "./intelligence-types";
import type { IntelligenceFinding } from "./intelligence-result";

export interface IntelligenceEngineInput {
  analytics: AnalyticsContext;
  metrics: MetricResult[];
}

export interface IntelligenceRunResult {
  findings: IntelligenceFinding[];
  evaluatedRules: number;
  emittedRules: number;
}

// Build an IntelligenceContext from analytics + metric outputs. Pure.
export function buildIntelligenceContext(
  input: IntelligenceEngineInput,
): IntelligenceContext {
  const byId = new Map<string, MetricResult>();
  for (const m of input.metrics) byId.set(m.metricId, m);

  return {
    analytics: input.analytics,
    metrics: byId,
    get(id) {
      return byId.get(id);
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

function evaluateRule(
  rule: IntelligenceRuleDefinition,
  ctx: IntelligenceContext,
): IntelligenceFinding[] {
  let out: IntelligenceFinding | IntelligenceFinding[] | null | undefined;
  try {
    out = rule.evaluate(ctx);
  } catch {
    return []; // rule failures must never crash the engine
  }
  if (!out) return [];
  return Array.isArray(out) ? out.filter(Boolean) : [out];
}

// Run every registered rule against pre-computed analytics + metrics.
export function runIntelligence(input: IntelligenceEngineInput): IntelligenceRunResult {
  const ctx = buildIntelligenceContext(input);
  const rules = listIntelligenceRules();
  const findings: IntelligenceFinding[] = [];
  let emitted = 0;
  for (const rule of rules) {
    const emittedFindings = evaluateRule(rule, ctx);
    if (emittedFindings.length > 0) emitted++;
    for (const f of emittedFindings) findings.push(f);
  }
  return { findings, evaluatedRules: rules.length, emittedRules: emitted };
}

// One-shot convenience: run the analytics engine, then the intelligence engine.
export function runIntelligenceFromEvents(
  input: EngineInput,
  metricIds?: string[],
): IntelligenceRunResult {
  const analytics = buildAnalyticsContext(input);
  const metrics = runMetrics(analytics, metricIds);
  return runIntelligence({ analytics, metrics });
}
