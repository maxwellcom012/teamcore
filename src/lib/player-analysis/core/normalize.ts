// Player Analysis — deterministic radar normalization.
//
// The radar plots 0–100 scores only. Scoring is fully deterministic and
// documented; no AI and no arbitrary weighting are involved.
//
// Rule 1 — cohort benchmark (preferred):
//   For a given metric and position template, build the cohort of players that
//   share the template and have played at least MIN_COHORT_MINUTES under the
//   active filters. When the cohort holds at least MIN_COHORT_SIZE values,
//   the score is a min–max projection onto 0–100 across the cohort:
//       score = 100 * (v - lo) / (hi - lo)
//   with lo/hi the cohort minimum/maximum. When hi == lo every player scores 50.
//
// Rule 2 — reference ceiling (fallback):
//   When the cohort is too small, the score uses the metric's documented
//   `referenceMax` (percentages use 100):
//       score = 100 * clamp(v, 0, referenceMax) / referenceMax
//
// Metrics flagged `lowerIsBetter` are inverted (100 - score) so a higher radar
// value always means better performance.
//
// The compared value is the per-90 figure for counting metrics and the raw
// figure for percentages and absolute values — never a mix of units.

import { getMetric } from "./metrics";
import type { MetricReliability, MetricValue, PlayerAnalysis } from "./types";


export const MIN_COHORT_MINUTES = 90;
export const MIN_COHORT_SIZE = 3;

export type NormalizationBasis = "cohort" | "reference";

export interface MetricScale {
  metricId: string;
  basis: NormalizationBasis;
  lo: number;
  hi: number;
  /** Number of cohort values behind the scale (0 for reference ceilings). */
  cohortSize: number;
}

export interface RadarScore {
  metricId: string;
  label: string;
  /** 0–100, null when the player has no value for this metric. */
  score: number | null;
  /** The underlying value the score was derived from (per 90 for counts). */
  value: number | null;
  /** Raw total for counts / the percentage itself for ratios. */
  raw: number | null;
  /** Per-90 value for count metrics, null for percentages. */
  per90: number | null;
  kind?: MetricValue["kind"];
  unit?: string;
  basis: NormalizationBasis;
  /** Cohort values behind the scale — how much the score can be trusted. */
  cohortSize: number;
  /** Ratio axes only: dataset-level tagging reliability. */
  reliability?: MetricReliability;
  /** Ratio axes only: fewer attempts than the documented minimum sample. */
  lowSample?: boolean;
}

/**
 * The value a metric contributes to the radar.
 *
 * Count metrics are ALWAYS compared per 90 so a player with 600 minutes and 60
 * progressive passes (9 per 90) does not outrank a player with 180 minutes and
 * 30 progressive passes (15 per 90). Percentages and absolute values use the
 * raw figure. Tables may toggle Total/Per 90; the radar methodology is fixed.
 */
export function comparableValue(v: MetricValue | undefined): number | null {
  if (!v) return null;
  if (v.kind === "count") return v.per90;
  return v.raw;
}

/** A ratio whose family is not reliably outcome-tagged must not be scored. */
function usableForScale(v: MetricValue | undefined): boolean {
  if (!v) return false;
  return v.reliability !== "unreliable";
}


function clamp(n: number, lo: number, hi: number): number {
  return n < lo ? lo : n > hi ? hi : n;
}

/**
 * Build one scale per metric from the cohort of players that share a template.
 * `cohort` should already be restricted to the relevant template.
 */
export function buildScales(
  metricIds: string[],
  cohort: PlayerAnalysis[],
): Record<string, MetricScale> {
  const eligible = cohort.filter((p) => p.minutes >= MIN_COHORT_MINUTES);
  const out: Record<string, MetricScale> = {};

  for (const id of metricIds) {
    const def = getMetric(id);
    const referenceMax = def?.referenceMax ?? 100;

    const values: number[] = [];
    for (const p of eligible) {
      const mv = p.metrics[id];
      if (!usableForScale(mv)) continue;
      const v = comparableValue(mv);
      if (v != null && Number.isFinite(v)) values.push(v);
    }


    if (values.length >= MIN_COHORT_SIZE) {
      out[id] = {
        metricId: id,
        basis: "cohort",
        lo: Math.min(...values),
        hi: Math.max(...values),
        cohortSize: values.length,
      };
    } else {
      out[id] = { metricId: id, basis: "reference", lo: 0, hi: referenceMax, cohortSize: 0 };
    }
  }
  return out;
}

/** Project one value onto 0–100 using a scale. */
export function scoreValue(
  metricId: string,
  value: number | null,
  scale: MetricScale | undefined,
): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  const def = getMetric(metricId);
  const lo = scale?.lo ?? 0;
  const hi = scale?.hi ?? def?.referenceMax ?? 100;

  let score: number;
  if (hi <= lo) score = 50;
  else score = (100 * (clamp(value, lo, hi) - lo)) / (hi - lo);

  if (def?.lowerIsBetter) score = 100 - score;
  return Math.round(clamp(score, 0, 100) * 10) / 10;
}

/** Score an ordered metric list for one player. */
export function scorePlayer(
  player: PlayerAnalysis,
  metricIds: string[],
  scales: Record<string, MetricScale>,
): RadarScore[] {
  return metricIds.map((id) => {
    const mv = player.metrics[id];
    const value = comparableValue(mv);
    const unreliable = mv?.reliability === "unreliable";
    return {
      metricId: id,
      label: mv?.label ?? getMetric(id)?.label ?? id,
      score: unreliable ? null : scoreValue(id, value, scales[id]),
      value: unreliable ? null : value,
      raw: mv?.raw ?? null,
      per90: mv?.per90 ?? null,
      kind: mv?.kind,
      unit: mv?.unit,
      basis: scales[id]?.basis ?? "reference",
      cohortSize: scales[id]?.cohortSize ?? 0,
      reliability: mv?.reliability,
      lowSample: mv?.lowSample,
    };
  });
}
