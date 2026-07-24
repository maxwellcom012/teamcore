// Small helpers used by rule files to keep rule bodies declarative.

import type { IntelligenceContext } from "../core/intelligence-types";
import type {
  IntelligenceCategory,
  IntelligenceFinding,
  IntelligenceSeverity,
  IntelligenceSupportingMetric,
} from "../core/intelligence-result";
import { clamp01, combineConfidences } from "./confidence";

// Read a scalar for a metric id. Returns undefined when the metric is missing
// or emitted no readable numeric value.
export function readMetric(ctx: IntelligenceContext, id: string): number | undefined {
  return ctx.value(id);
}

// Read many metric ids in one call; missing metrics are dropped.
export function readMetrics(
  ctx: IntelligenceContext,
  ids: string[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of ids) {
    const v = ctx.value(id);
    if (typeof v === "number") out[id] = v;
  }
  return out;
}

export function support(
  ctx: IntelligenceContext,
  metric: string,
  note?: string,
): IntelligenceSupportingMetric | null {
  const v = ctx.value(metric);
  if (typeof v !== "number") return null;
  const m = ctx.get(metric);
  return { metric, value: v, label: m?.label, note };
}

export function anyHeuristic(ctx: IntelligenceContext, metrics: string[]): boolean {
  return metrics.some((m) => ctx.isHeuristic(m));
}

export function severityFromConfidence(confidence: number): IntelligenceSeverity {
  if (confidence >= 0.75) return "signature";
  if (confidence >= 0.45) return "notable";
  return "info";
}

export interface FindingSpec {
  ruleId: string;
  category: IntelligenceCategory;
  title: string;
  description: string;
  confidence: number;
  supporting: (IntelligenceSupportingMetric | null | undefined)[];
  heuristic?: boolean;
  variant?: string;
  meta?: Record<string, unknown>;
}

export function buildFinding(spec: FindingSpec): IntelligenceFinding {
  const supportingMetrics = spec.supporting.filter(
    (s): s is IntelligenceSupportingMetric => Boolean(s),
  );
  const confidence = clamp01(spec.confidence);
  return {
    id: spec.variant ? `${spec.ruleId}:${spec.variant}` : spec.ruleId,
    ruleId: spec.ruleId,
    category: spec.category,
    title: spec.title,
    description: spec.description,
    confidence,
    severity: severityFromConfidence(confidence),
    supportingMetrics,
    heuristic: Boolean(spec.heuristic),
    meta: spec.meta,
  };
}

// Convenience — combine a list of partial confidences into a single value.
export const combine = combineConfidences;
