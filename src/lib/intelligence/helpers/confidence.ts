// Deterministic confidence utilities.
//
// Confidence is a function of:
//   1. Distance of the primary metric from the decision threshold.
//   2. Consistency across supporting metrics (all pointing the same way).
//
// No randomness. Same inputs → same output.

import { CONFIDENCE_SPAN_DEFAULT } from "./thresholds";

export function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0;
  if (x < 0) return 0;
  if (x > 1) return 1;
  return x;
}

// Confidence from a one-sided threshold crossing.
// direction "above": value must exceed threshold; "below": value must be under it.
export function confidenceFromThreshold(
  value: number,
  threshold: number,
  direction: "above" | "below",
  span: number = CONFIDENCE_SPAN_DEFAULT,
): number {
  if (!Number.isFinite(value) || !Number.isFinite(threshold) || span <= 0) return 0;
  const delta = direction === "above" ? value - threshold : threshold - value;
  if (delta <= 0) return 0;
  return clamp01(delta / span);
}

// Confidence from a two-sided band. Returns 0 when value is inside the band,
// scales up as the value moves further outside on the specified side.
export function confidenceFromBand(
  value: number,
  low: number,
  high: number,
  direction: "outside_high" | "outside_low" | "inside",
  span: number = CONFIDENCE_SPAN_DEFAULT,
): number {
  if (!Number.isFinite(value)) return 0;
  if (direction === "outside_high") {
    return confidenceFromThreshold(value, high, "above", span);
  }
  if (direction === "outside_low") {
    return confidenceFromThreshold(value, low, "below", span);
  }
  // "inside": strongest when centered in the band
  const mid = (low + high) / 2;
  const halfWidth = Math.max(1e-9, (high - low) / 2);
  const dist = Math.abs(value - mid);
  return clamp01(1 - dist / halfWidth);
}

// Combine multiple partial confidences with the weakest-link principle
// (min) blended with the arithmetic mean. This ensures that a rule whose
// supporting metrics diverge cannot claim a strong finding.
export function combineConfidences(parts: number[]): number {
  const filtered = parts.filter((p) => Number.isFinite(p));
  if (filtered.length === 0) return 0;
  const mean = filtered.reduce((a, b) => a + b, 0) / filtered.length;
  const min = Math.min(...filtered);
  return clamp01(0.5 * mean + 0.5 * min);
}
