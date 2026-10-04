/**
 * Player State — unified metrics engine combining Wellness (readiness)
 * and sRPE (internal training load).
 *
 * References:
 *  - Foster (1998) — Session RPE method
 *  - Gabbett (2016) — Acute:Chronic Workload Ratio (ACWR)
 *  - Impellizzeri et al. — Internal/External load
 *  - Bourdon et al. — Monitoring athlete training loads
 *
 * All functions are pure and side-effect free — safe for both browser
 * and server bundles.
 */

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

export type DayClassification =
  | "complete" // has both wellness + srpe (or srpe not expected)
  | "partial" // one signal present, other missing but expected
  | "missing" // expected signals absent
  | "rest"; // no session scheduled → 0 load is legitimate

export type Confidence = "high" | "medium" | "low";

export type PlayerStateFlag = "optimal" | "caution" | "high-risk";

export type DayPoint = {
  date: string; // YYYY-MM-DD
  /** raw sRPE load (min × rpe) actually submitted */
  load: number;
  /** true when a training/match session was scheduled AND attended */
  sessionExpected: boolean;
  /** true when player submitted sRPE for expected session */
  srpeSubmitted: boolean;
  /** wellness score 0..100, null if not submitted */
  wellness: number | null;
  /** true if wellness was submitted (regardless of value validity) */
  wellnessSubmitted: boolean;
};

export type EnrichedDay = DayPoint & {
  classification: DayClassification;
  /** wellness after LOCF / rolling-mean imputation (0..100) */
  imputedWellness: number | null;
  /** whether wellness value was imputed */
  wellnessImputed: boolean;
  /** load after imputation (only for sessions where player attended) */
  imputedLoad: number;
  loadImputed: boolean;
  /** load adjusted by readiness: L × (1 + (100 − W)/100 × 0.3) */
  adjustedLoad: number;
};

export type PlayerStateMetrics = {
  daily: EnrichedDay[];
  readiness: {
    score: number | null; // avg wellness last 7d (0..100)
    trend: number; // delta vs prior 7d
    confidence: Confidence;
  };
  load: {
    acute7d: number; // sum last 7 days (AU)
    chronic28d: number; // sum last 28 days (AU)
    acwr: number | null; // acute-daily / chronic-daily
    monotony: number | null; // mean/SD over last 7d
    strain: number | null; // weekly load × monotony
    weeklyStrainSeries: Array<{ weekStart: string; strain: number | null }>;
    confidence: Confidence;
  };
  adjusted: {
    weeklyAdjusted: number; // sum of adjustedLoad last 7d
    confidence: Confidence;
  };
  compliance: {
    wellnessRate: number; // 0..1 over the window
    srpeRate: number; // 0..1 over expected sessions
    overall: number; // 0..1
    band: "green" | "amber" | "red";
  };
  /** Rolling ACWR per day (acute 7d vs chronic 28d), null until enough history. */
  acwrSeries: Array<{ date: string; acwr: number | null; acute7d: number; chronic28d: number }>;
  wellnessActive: boolean;
  state: PlayerStateFlag;
  reasons: string[]; // human-readable justification for state
};

/* ------------------------------------------------------------------ */
/* Constants — validated against sport-science literature             */
/* ------------------------------------------------------------------ */

export const ACWR_SWEET_LOW = 0.8;
export const ACWR_SWEET_HIGH = 1.3;
export const ACWR_DANGER = 1.5;
export const MONOTONY_HIGH = 2.0;
export const WELLNESS_LOW = 50;
export const WELLNESS_CAUTION = 65;

/** Readiness-adjustment coefficient — Wellness deficit inflates perceived load. */
export const READINESS_ADJUST_K = 0.3;

/* ------------------------------------------------------------------ */
/* Small helpers                                                      */
/* ------------------------------------------------------------------ */

export function isoDaysAgo(days: number, from: Date = new Date()): string {
  const d = new Date(from);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

export function dateRange(fromIso: string, toIso: string): string[] {
  const out: string[] = [];
  const start = new Date(fromIso + "T00:00:00Z");
  const end = new Date(toIso + "T00:00:00Z");
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function stdev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  const v = xs.reduce((s, x) => s + (x - m) * (x - m), 0) / xs.length;
  return Math.sqrt(v);
}

/* ------------------------------------------------------------------ */
/* Missing-data handling                                              */
/* ------------------------------------------------------------------ */

/**
 * Impute wellness for a specific day using LOCF (≤48h) or the player's
 * 14-day rolling mean. Returns null when no prior data exists.
 */
export function imputeWellness(
  day: string,
  history: Array<{ date: string; score: number | null }>,
): { value: number | null; imputed: boolean } {
  const own = history.find((r) => r.date === day);
  if (own && own.score !== null) return { value: own.score, imputed: false };

  // LOCF within 48h
  const target = new Date(day + "T00:00:00Z").getTime();
  const priors = history
    .filter((r) => r.score !== null && r.date < day)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const locf = priors[0];
  if (locf) {
    const ageDays = (target - new Date(locf.date + "T00:00:00Z").getTime()) / 86_400_000;
    if (ageDays <= 2) return { value: locf.score!, imputed: true };
  }

  // 14-day rolling mean
  const cutoff = isoDaysAgo(14, new Date(day + "T00:00:00Z"));
  const window = history.filter((r) => r.score !== null && r.date >= cutoff && r.date < day);
  if (window.length === 0) return { value: null, imputed: false };
  const m = mean(window.map((r) => r.score!));
  return { value: Math.round(m), imputed: true };
}

/**
 * Impute sRPE load for an attended session where the player did not
 * submit RPE. Uses the team's mean load for that same session-date, if
 * provided. Returns 0 if no team data — flagged in `imputed`.
 */
export function imputeLoad(
  day: string,
  teamMeanByDate: Record<string, number> | undefined,
): { value: number; imputed: boolean } {
  const m = teamMeanByDate?.[day];
  if (m !== undefined && m > 0) return { value: Math.round(m), imputed: true };
  return { value: 0, imputed: false };
}

/* ------------------------------------------------------------------ */
/* Core sport-science formulas                                        */
/* ------------------------------------------------------------------ */

export function computeAcwr(acute7d: number, chronic28d: number): number | null {
  if (chronic28d <= 0) return null;
  const acuteDaily = acute7d / 7;
  const chronicDaily = chronic28d / 28;
  if (chronicDaily <= 0) return null;
  return Math.round((acuteDaily / chronicDaily) * 100) / 100;
}

export function computeMonotony(dailyLoads: number[]): number | null {
  if (dailyLoads.length < 2) return null;
  const m = mean(dailyLoads);
  if (m <= 0) return null;
  const sd = stdev(dailyLoads);
  if (sd <= 0) return null;
  return Math.round((m / sd) * 100) / 100;
}

export function computeStrain(weeklyLoad: number, monotony: number | null): number | null {
  if (monotony === null || weeklyLoad <= 0) return null;
  return Math.round(weeklyLoad * monotony);
}

/**
 * Foster-style readiness adjustment: a fatigued athlete perceives the
 * same external load as more demanding — inflate the internal load
 * proportional to wellness deficit.
 */
export function adjustLoadByReadiness(load: number, wellness: number | null): number {
  if (load <= 0) return 0;
  if (wellness === null) return load;
  const deficit = Math.max(0, 100 - wellness) / 100;
  return Math.round(load * (1 + deficit * READINESS_ADJUST_K));
}

/* ------------------------------------------------------------------ */
/* Confidence gates                                                   */
/* ------------------------------------------------------------------ */

export function readinessConfidence(sampleSize: number): Confidence {
  if (sampleSize >= 5) return "high";
  if (sampleSize >= 3) return "medium";
  return "low";
}

export function loadConfidence(daysInAcute: number, daysInChronic: number): Confidence {
  if (daysInAcute >= 4 && daysInChronic >= 20) return "high";
  if (daysInAcute >= 3 && daysInChronic >= 12) return "medium";
  return "low";
}

/* ------------------------------------------------------------------ */
/* Main aggregator — enrich + classify + score                        */
/* ------------------------------------------------------------------ */

export function enrichDays(
  points: DayPoint[],
  wellnessHistory: Array<{ date: string; score: number | null }>,
  teamMeanLoadByDate?: Record<string, number>,
): EnrichedDay[] {
  return points.map((p) => {
    let classification: DayClassification;
    if (!p.sessionExpected && !p.wellnessSubmitted) classification = "rest";
    else if (p.wellnessSubmitted && (!p.sessionExpected || p.srpeSubmitted))
      classification = "complete";
    else if (p.wellnessSubmitted || p.srpeSubmitted) classification = "partial";
    else classification = "missing";

    const wImp = imputeWellness(p.date, wellnessHistory);
    let imputedLoad = p.load;
    let loadImputed = false;
    if (p.sessionExpected && !p.srpeSubmitted) {
      const r = imputeLoad(p.date, teamMeanLoadByDate);
      imputedLoad = r.value;
      loadImputed = r.imputed;
    }
    const adjustedLoad = adjustLoadByReadiness(imputedLoad, wImp.value);
    return {
      ...p,
      classification,
      imputedWellness: wImp.value,
      wellnessImputed: wImp.imputed,
      imputedLoad,
      loadImputed,
      adjustedLoad,
    };
  });
}

export function computePlayerState(
  points: DayPoint[],
  wellnessHistory: Array<{ date: string; score: number | null }>,
  teamMeanLoadByDate?: Record<string, number>,
  opts: { wellnessActive?: boolean } = {},
): PlayerStateMetrics {
  const wellnessActive = opts.wellnessActive ?? true;
  const daily = enrichDays(points, wellnessHistory, teamMeanLoadByDate);
  // Sort ascending
  daily.sort((a, b) => (a.date < b.date ? -1 : 1));

  const last7 = daily.slice(-7);
  const last28 = daily.slice(-28);

  // Readiness
  const wellness7 = last7.map((d) => d.wellness).filter((v): v is number => typeof v === "number");
  const prior7 = daily
    .slice(-14, -7)
    .map((d) => d.wellness)
    .filter((v): v is number => typeof v === "number");
  const readinessScore = wellness7.length > 0 ? Math.round(mean(wellness7)) : null;
  const readinessTrend =
    wellness7.length > 0 && prior7.length > 0
      ? Math.round((mean(wellness7) - mean(prior7)) * 10) / 10
      : 0;

  // Load
  const acute7d = last7.reduce((s, d) => s + d.imputedLoad, 0);
  const chronic28d = last28.reduce((s, d) => s + d.imputedLoad, 0);
  const daysInAcute = last7.filter((d) => d.srpeSubmitted || d.loadImputed).length;
  const daysInChronic = last28.filter((d) => d.srpeSubmitted || d.loadImputed).length;
  const acwr = computeAcwr(acute7d, chronic28d);
  const monotony = computeMonotony(last7.map((d) => d.imputedLoad));
  const strain = computeStrain(acute7d, monotony);

  // Weekly strain series over the full window
  const weeklyStrainSeries: Array<{ weekStart: string; strain: number | null }> = [];
  for (let i = daily.length; i >= 7; i -= 7) {
    const week = daily.slice(Math.max(0, i - 7), i);
    if (week.length < 3) continue;
    const wLoad = week.reduce((s, d) => s + d.imputedLoad, 0);
    const wMon = computeMonotony(week.map((d) => d.imputedLoad));
    weeklyStrainSeries.unshift({
      weekStart: week[0].date,
      strain: computeStrain(wLoad, wMon),
    });
  }

  // Compliance
  const expectedWellness = daily.length;
  const submittedWellness = daily.filter((d) => d.wellnessSubmitted).length;
  const expectedSrpe = daily.filter((d) => d.sessionExpected).length;
  const submittedSrpe = daily.filter((d) => d.sessionExpected && d.srpeSubmitted).length;
  const wellnessRate = expectedWellness > 0 ? submittedWellness / expectedWellness : 1;
  const srpeRate = expectedSrpe > 0 ? submittedSrpe / expectedSrpe : 1;
  // When Wellness is switched off, compliance is sRPE-only so players are not penalised.
  const overall = wellnessActive ? (wellnessRate + srpeRate) / 2 : srpeRate;
  const band: "green" | "amber" | "red" =
    overall >= 0.8 ? "green" : overall >= 0.6 ? "amber" : "red";

  // State + reasons
  const reasons: string[] = [];
  let state: PlayerStateFlag = "optimal";
  if (acwr !== null && acwr > ACWR_DANGER) {
    state = "high-risk";
    reasons.push(`ACWR ${acwr.toFixed(2)} exceeds danger threshold (${ACWR_DANGER})`);
  } else if (readinessScore !== null && readinessScore < WELLNESS_LOW && acute7d > chronic28d / 4) {
    state = "high-risk";
    reasons.push(`Low readiness (${readinessScore}) combined with above-average acute load`);
  } else if (acwr !== null && acwr >= ACWR_SWEET_HIGH) {
    state = "caution";
    reasons.push(`ACWR ${acwr.toFixed(2)} in caution zone`);
  } else if (monotony !== null && monotony > MONOTONY_HIGH) {
    state = "caution";
    reasons.push(`Training monotony ${monotony.toFixed(2)} > ${MONOTONY_HIGH}`);
  } else if (readinessScore !== null && readinessScore < WELLNESS_CAUTION) {
    state = "caution";
    reasons.push(`Readiness ${readinessScore} in caution zone`);
  } else if (acwr !== null && acwr < ACWR_SWEET_LOW) {
    state = "caution";
    reasons.push(`ACWR ${acwr.toFixed(2)} below undertraining threshold`);
  } else {
    reasons.push("All indicators within optimal range");
  }

  const acwrSeries = daily.map((d, i) => {
    const a = daily.slice(Math.max(0, i - 6), i + 1).reduce((s, x) => s + x.imputedLoad, 0);
    const c = daily.slice(Math.max(0, i - 27), i + 1).reduce((s, x) => s + x.imputedLoad, 0);
    // Only meaningful once a full 28-day chronic window exists.
    const acwr = i >= 27 ? computeAcwr(a, c) : null;
    return { date: d.date, acwr, acute7d: Math.round(a), chronic28d: Math.round(c) };
  });

  return {
    daily,
    acwrSeries,
    wellnessActive,
    readiness: {
      score: readinessScore,
      trend: readinessTrend,
      confidence: readinessConfidence(wellness7.length),
    },
    load: {
      acute7d: Math.round(acute7d),
      chronic28d: Math.round(chronic28d),
      acwr,
      monotony,
      strain,
      weeklyStrainSeries,
      confidence: loadConfidence(daysInAcute, daysInChronic),
    },
    adjusted: {
      weeklyAdjusted: Math.round(last7.reduce((s, d) => s + d.adjustedLoad, 0)),
      confidence: readinessConfidence(wellness7.length),
    },
    compliance: { wellnessRate, srpeRate, overall, band },
    state,
    reasons,
  };
}
