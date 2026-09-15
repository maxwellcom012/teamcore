// Metric reliability — one shared rule for "how much can this number be trusted?".
//
// Confidence is derived from two things only, both of which are counted from
// the stored data: how complete the required tagging is, and how large the
// sample is. Nothing is estimated, smoothed or filled in. A Low confidence
// number is still the real number — it just rests on thin data.

export type ConfidenceLevel = "high" | "medium" | "low";

export interface ConfidenceInput {
  /** Share (0..100) of the rows that carry every field the metric needs. */
  completenessPct: number | null;
  /** How many rows the metric was computed from. */
  sample: number;
  /** Smallest sample that can carry a High rating (defaults to 30). */
  minSampleForHigh?: number;
  /** Smallest sample that can carry a Medium rating (defaults to 10). */
  minSampleForMedium?: number;
}

export interface ConfidenceVerdict {
  level: ConfidenceLevel;
  /** Plain-language reason, safe to show in the UI. */
  reason: string;
  completenessPct: number | null;
  sample: number;
}

/** Documented thresholds — never model-derived. */
export const HIGH_COMPLETENESS = 90;
export const MEDIUM_COMPLETENESS = 70;
export const DEFAULT_MIN_SAMPLE_HIGH = 30;
export const DEFAULT_MIN_SAMPLE_MEDIUM = 10;

export function metricConfidence(input: ConfidenceInput): ConfidenceVerdict {
  const { completenessPct, sample } = input;
  const highSample = input.minSampleForHigh ?? DEFAULT_MIN_SAMPLE_HIGH;
  const mediumSample = input.minSampleForMedium ?? DEFAULT_MIN_SAMPLE_MEDIUM;

  const base = { completenessPct, sample };

  if (sample <= 0) {
    return { ...base, level: "low", reason: "No tagged data yet" };
  }
  if (completenessPct == null) {
    return { ...base, level: "low", reason: "Required tagging is not recorded" };
  }
  if (sample < mediumSample) {
    return { ...base, level: "low", reason: `Only ${sample} recorded action(s)` };
  }
  if (completenessPct < MEDIUM_COMPLETENESS) {
    return {
      ...base,
      level: "low",
      reason: `${completenessPct.toFixed(0)}% of the required tagging is present`,
    };
  }
  if (sample < highSample || completenessPct < HIGH_COMPLETENESS) {
    return {
      ...base,
      level: "medium",
      reason:
        sample < highSample
          ? `${sample} recorded actions — small sample`
          : `${completenessPct.toFixed(0)}% of the required tagging is present`,
    };
  }
  return {
    ...base,
    level: "high",
    reason: `${sample} actions, ${completenessPct.toFixed(0)}% tagged`,
  };
}

export const CONFIDENCE_LABEL: Record<ConfidenceLevel, string> = {
  high: "High confidence",
  medium: "Medium confidence",
  low: "Low confidence",
};

/** The weakest of several confidence verdicts — a combined metric is never
 *  more trustworthy than its weakest input. */
export function weakestConfidence(levels: readonly ConfidenceLevel[]): ConfidenceLevel {
  if (levels.includes("low")) return "low";
  if (levels.includes("medium")) return "medium";
  return "high";
}
