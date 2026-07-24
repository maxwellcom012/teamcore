// Internal helpers for rule files. Not exported from the package.

import type { IntelligenceContext } from "../core/intelligence-context";

export function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0;
  if (x < 0) return 0;
  if (x > 1) return 1;
  return x;
}

export function toPct100(x: number): number {
  return Math.round(clamp01(x) * 100);
}

// Distance-from-threshold → 0..1 confidence, saturating at `span`.
export function distanceConfidence(
  value: number,
  threshold: number,
  direction: "above" | "below",
  span = 0.15,
): number {
  if (!Number.isFinite(value) || !Number.isFinite(threshold) || span <= 0) return 0;
  const delta = direction === "above" ? value - threshold : threshold - value;
  if (delta <= 0) return 0;
  return clamp01(delta / span);
}

// Combine partial confidences via 50/50 mean + weakest-link blend.
export function combineConfidences(parts: number[]): number {
  const filtered = parts.filter((p) => Number.isFinite(p));
  if (filtered.length === 0) return 0;
  const mean = filtered.reduce((a, b) => a + b, 0) / filtered.length;
  const min = Math.min(...filtered);
  return clamp01(0.5 * mean + 0.5 * min);
}

export function readValue(ctx: IntelligenceContext, id: string): number | undefined {
  return ctx.value(id);
}

// Format a percentage-style metric for display in details.
export function fmtPct(value: number | undefined): string {
  if (value == null || !Number.isFinite(value)) return "n/a";
  return `${Math.round(value * 100)}%`;
}
