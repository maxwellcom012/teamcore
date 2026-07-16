/**
 * Pure helper: compute advanced wellness intelligence from a series of
 * daily wellness submissions + answers.
 *
 * No DB access, no side effects — safe to run on the server or in the
 * browser. All wellness_questions raw values are on a 1..5 scale where
 *   sleep, mood            → higher is better
 *   fatigue, soreness, stress → higher is worse (invert:true in DB)
 *
 * The `score` field is the pre-computed daily wellness score (0..100)
 * from wellness_submissions.score. We reuse it verbatim for the top-line
 * score, trend delta, and red-flag day count.
 */

export type WellnessCategory =
  | "sleep"
  | "fatigue"
  | "soreness"
  | "stress"
  | "mood";

/** Map wellness_questions.key → intelligence category. */
export const WELLNESS_KEY_TO_CATEGORY: Record<string, WellnessCategory> = {
  sleep_quality: "sleep",
  fatigue: "fatigue",
  muscle_soreness: "soreness",
  stress: "stress",
  mood: "mood",
};

/** Fallback: derive category from a free-text label if the key isn't seeded. */
export function inferWellnessCategoryFromLabel(label: string): WellnessCategory | null {
  const s = label.toLowerCase();
  if (s.includes("sleep")) return "sleep";
  if (s.includes("fatigue") || s.includes("tired") || s.includes("energy")) return "fatigue";
  if (s.includes("sore") || s.includes("muscle") || s.includes("pain")) return "soreness";
  if (s.includes("stress") || s.includes("anxi")) return "stress";
  if (s.includes("mood")) return "mood";
  return null;
}

export type DailyWellness = {
  /** ISO date (YYYY-MM-DD) */
  date: string;
  /** Overall submission score, 0..100 or null when missing */
  score: number | null;
  /** Raw 1..5 answers by category. Missing categories → undefined. */
  values: Partial<Record<WellnessCategory, number | null>>;
};

export type WellnessBreakdown = {
  sleep: number | null;
  fatigue: number | null;
  soreness: number | null;
  stress: number | null;
  mood: number | null;
  /** Composite readiness (0..5), derived from the wellness score */
  readiness: number | null;
};

export type WellnessTrendDirection = "improving" | "stable" | "declining";

export type WellnessRiskFlag = {
  key:
    | "HIGH_FATIGUE"
    | "POOR_SLEEP"
    | "HIGH_SORENESS"
    | "HIGH_STRESS"
    | "MULTIPLE_RED_FLAGS"
    | "DECLINING_TREND";
  label: string;
  severity: "low" | "medium" | "high";
  detail: string;
};

export type WellnessIntelligence = {
  /** Rounded average of daily scores in the last 7 days (0..100). 0 if no data. */
  score: number;
  breakdown: WellnessBreakdown;
  trend: {
    direction: WellnessTrendDirection;
    /** Score delta = last7 avg − prior7 avg (rounded to 1dp) */
    delta7d: number;
  };
  /** Days in the last 7 with score < amber threshold. */
  red_flag_days: number;
  risk_flags: WellnessRiskFlag[];
  /** Number of submissions the intelligence was derived from (last 7d). */
  sample_size_7d: number;
};

export type WellnessThresholds = {
  /** Wellness score above this = healthy (0..100). Default 75. */
  green: number;
  /** Wellness score below this = red flag day (0..100). Default 50. */
  amber: number;
};

const CATEGORY_LABEL: Record<WellnessCategory, string> = {
  sleep: "Sleep",
  fatigue: "Fatigue",
  soreness: "Muscle soreness",
  stress: "Stress",
  mood: "Mood",
};

/** Compute the intelligence bundle from the last 14 days of daily wellness. */
export function computeWellnessIntelligence(
  daily: DailyWellness[],
  thresholds: WellnessThresholds = { green: 75, amber: 50 },
): WellnessIntelligence {
  // Sort ascending by date, take the trailing 14 days worth of data we get.
  const rows = [...daily].sort((a, b) => (a.date < b.date ? -1 : 1));
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const dayMs = 86_400_000;
  const cutoff7 = new Date(today.getTime() - 6 * dayMs).toISOString().slice(0, 10);
  const cutoff14 = new Date(today.getTime() - 13 * dayMs).toISOString().slice(0, 10);
  const cutoff3 = new Date(today.getTime() - 2 * dayMs).toISOString().slice(0, 10);

  const last7 = rows.filter((r) => r.date >= cutoff7);
  const prior7 = rows.filter((r) => r.date >= cutoff14 && r.date < cutoff7);
  const last3 = rows.filter((r) => r.date >= cutoff3);

  // ── score & red flag days (last 7d) ──────────────────────────────
  const scored7 = last7.filter((r) => r.score !== null);
  const sum7 = scored7.reduce((s, r) => s + (r.score ?? 0), 0);
  const avg7 = scored7.length > 0 ? sum7 / scored7.length : 0;
  const scoreRounded = Math.round(avg7);
  const redFlagDays = scored7.filter((r) => (r.score ?? 0) < thresholds.amber).length;

  // ── trend (score delta 7d vs prior 7d) ───────────────────────────
  const scoredPrior = prior7.filter((r) => r.score !== null);
  const priorAvg =
    scoredPrior.length > 0
      ? scoredPrior.reduce((s, r) => s + (r.score ?? 0), 0) / scoredPrior.length
      : null;
  const delta = priorAvg !== null && scored7.length > 0 ? avg7 - priorAvg : 0;
  const deltaRounded = Math.round(delta * 10) / 10;
  const direction: WellnessTrendDirection =
    priorAvg === null || scored7.length === 0
      ? "stable"
      : delta > 5
        ? "improving"
        : delta < -5
          ? "declining"
          : "stable";

  // ── breakdown (raw 1..5 averages, last 7d) ───────────────────────
  const breakdown: WellnessBreakdown = {
    sleep: avgCategory(last7, "sleep"),
    fatigue: avgCategory(last7, "fatigue"),
    soreness: avgCategory(last7, "soreness"),
    stress: avgCategory(last7, "stress"),
    mood: avgCategory(last7, "mood"),
    readiness: scored7.length > 0 ? Math.round((avg7 / 20) * 10) / 10 : null,
  };

  // ── risk flags (deterministic) ───────────────────────────────────
  const risk_flags: WellnessRiskFlag[] = [];
  const fatigue3 = avgCategory(last3, "fatigue");
  const sleep7 = breakdown.sleep;
  const soreness3 = avgCategory(last3, "soreness");
  const stress3 = avgCategory(last3, "stress");

  if (fatigue3 !== null && fatigue3 >= 3.5) {
    risk_flags.push({
      key: "HIGH_FATIGUE",
      label: "High fatigue",
      severity: fatigue3 >= 4 ? "high" : "medium",
      detail: `Fatigue averaging ${fatigue3.toFixed(1)}/5 over the last 3 days`,
    });
  }
  if (sleep7 !== null && sleep7 <= 2.5) {
    risk_flags.push({
      key: "POOR_SLEEP",
      label: "Poor sleep",
      severity: sleep7 <= 2 ? "high" : "medium",
      detail: `Sleep quality averaging ${sleep7.toFixed(1)}/5 over the last 7 days`,
    });
  }
  if (soreness3 !== null && soreness3 >= 3.5) {
    risk_flags.push({
      key: "HIGH_SORENESS",
      label: "High muscle soreness",
      severity: soreness3 >= 4 ? "high" : "medium",
      detail: `Soreness averaging ${soreness3.toFixed(1)}/5 over the last 3 days`,
    });
  }
  if (stress3 !== null && stress3 >= 3.5) {
    risk_flags.push({
      key: "HIGH_STRESS",
      label: "High stress",
      severity: stress3 >= 4 ? "high" : "medium",
      detail: `Stress averaging ${stress3.toFixed(1)}/5 over the last 3 days`,
    });
  }
  if (redFlagDays >= 3) {
    risk_flags.push({
      key: "MULTIPLE_RED_FLAGS",
      label: "Multiple red-flag days",
      severity: redFlagDays >= 5 ? "high" : "medium",
      detail: `${redFlagDays} red-flag day${redFlagDays === 1 ? "" : "s"} in the last 7 days`,
    });
  }
  if (direction === "declining") {
    risk_flags.push({
      key: "DECLINING_TREND",
      label: "Declining wellness trend",
      severity: deltaRounded <= -10 ? "high" : "medium",
      detail: `Wellness score down ${Math.abs(deltaRounded).toFixed(1)} pts vs previous 7 days`,
    });
  }

  return {
    score: scored7.length > 0 ? scoreRounded : 0,
    breakdown,
    trend: { direction, delta7d: deltaRounded },
    red_flag_days: redFlagDays,
    risk_flags,
    sample_size_7d: scored7.length,
  };
}

function avgCategory(rows: DailyWellness[], cat: WellnessCategory): number | null {
  const values = rows
    .map((r) => r.values[cat])
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (values.length === 0) return null;
  const s = values.reduce((a, b) => a + b, 0);
  return Math.round((s / values.length) * 10) / 10;
}

export function wellnessCategoryLabel(cat: WellnessCategory): string {
  return CATEGORY_LABEL[cat];
}
