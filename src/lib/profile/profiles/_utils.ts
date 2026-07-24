// Internal helpers shared across profile files. Not exported from the
// package. Pure functions only.

import type { ProfileContext } from "../core/profile-context";

export function clamp100(n: number): number {
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 100) return 100;
  return Math.round(n);
}

// Weakest-link blended with the mean, mirroring the layers below.
export function blendConfidence(parts: number[]): number {
  const filtered = parts.filter((p) => Number.isFinite(p) && p > 0);
  if (filtered.length === 0) return 0;
  const mean = filtered.reduce((a, b) => a + b, 0) / filtered.length;
  const min = Math.min(...filtered);
  return clamp100(0.5 * mean + 0.5 * min);
}

export function readMetric(ctx: ProfileContext, id: string): number | undefined {
  return ctx.value(id);
}

export function readFindingMetaString(
  ctx: ProfileContext,
  ruleId: string,
  key: string,
): string | undefined {
  const f = ctx.getFinding(ruleId);
  const raw = f?.meta?.[key];
  return typeof raw === "string" ? raw : undefined;
}
