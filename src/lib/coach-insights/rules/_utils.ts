// Internal helpers shared across coach-insight rule files. Not exported
// from the package. Pure functions only.

import type { InsightContext } from "../core/insight-context";
import { InsightPriority } from "../core/insight-types";

export function clamp100(n: number): number {
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 100) return 100;
  return Math.round(n);
}

// Map a 0..100 confidence to a coarse priority band. Rules can override.
export function priorityFromConfidence(conf: number): InsightPriority {
  if (conf >= 85) return InsightPriority.Critical;
  if (conf >= 65) return InsightPriority.High;
  if (conf >= 40) return InsightPriority.Medium;
  return InsightPriority.Low;
}

// Read a scalar metric via the context. Returns undefined if missing.
export function readMetric(ctx: InsightContext, id: string): number | undefined {
  return ctx.value(id);
}

// Read a finding's confidence (0..100). Returns undefined if missing.
export function readFindingConfidence(
  ctx: InsightContext,
  ruleId: string,
): number | undefined {
  return ctx.confidenceOf(ruleId);
}

// Read a string tag from finding.meta (rule authors sometimes store the
// selected variant there). Returns undefined if not present.
export function readFindingMetaString(
  ctx: InsightContext,
  ruleId: string,
  key: string,
): string | undefined {
  const f = ctx.getFinding(ruleId);
  const raw = f?.meta?.[key];
  return typeof raw === "string" ? raw : undefined;
}

// Combine a base confidence with a supporting confidence via weakest-link
// blended with the mean, mirroring the intelligence layer.
export function blendConfidence(parts: number[]): number {
  const filtered = parts.filter((p) => Number.isFinite(p) && p > 0);
  if (filtered.length === 0) return 0;
  const mean = filtered.reduce((a, b) => a + b, 0) / filtered.length;
  const min = Math.min(...filtered);
  return clamp100(0.5 * mean + 0.5 * min);
}
