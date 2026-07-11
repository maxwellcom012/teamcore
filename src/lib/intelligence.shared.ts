// Pure helpers shared between per-player and squad-wide intelligence paths.
// No server-only imports here — safe to include in either graph.

export type AvailabilityCategory = "available" | "monitor" | "limited" | "unavailable";

export type RiskIndicator = {
  key: string;
  label: string;
  level: "low" | "moderate" | "high";
  detail?: string;
};

export type AvailabilitySignals = {
  // Latest player_availability.state, or null
  current_state: string | null;
  // Active/recovering injuries for this player (deleted_at IS NULL)
  injuries: Array<{ status: "active" | "recovering"; severity: string }>;
  // Corrective compliance risk level (from ComplianceRisk.level)
  corrective_risk: "low" | "moderate" | "high" | null;
  // Load flags
  acwr: number | null;
  monotony: number | null;
  // Wellness red flags in the last 7 days
  wellness_red_flags_7d: number;
};

export type AvailabilityAssessment = {
  category: AvailabilityCategory;
  score: number; // 0-100 advisory
  primary_reason: string;
  indicators: RiskIndicator[];
};

/**
 * Category is primary output. Score is a display-only rollup.
 * Order of evaluation defines primary_reason.
 */
export function assessAvailability(s: AvailabilitySignals): AvailabilityAssessment {
  const indicators: RiskIndicator[] = [];
  let score = 100;
  let category: AvailabilityCategory = "available";
  let reason = "No issues detected";

  const hasSevereInjury = s.injuries.some(
    (i) => i.status === "active" && (i.severity === "severe" || i.severity === "season_ending"),
  );
  const activeInjury = s.injuries.find((i) => i.status === "active");
  const recoveringInjury = s.injuries.find((i) => i.status === "recovering");
  const unavailableState =
    s.current_state === "unavailable" ||
    s.current_state === "injured" ||
    s.current_state === "suspended";
  const modifiedState = s.current_state === "modified_training";
  const acwrHigh = s.acwr !== null && s.acwr > 1.5;
  const monotonyHigh = s.monotony !== null && s.monotony > 2;
  const highCorrective = s.corrective_risk === "high";

  // ── Deductions (score is advisory only) ──────────────────────────
  if (hasSevereInjury) score -= 60;
  if (unavailableState) score -= 60;
  if (modifiedState) score -= 30;
  if (activeInjury && !hasSevereInjury) score -= 25;
  if (highCorrective) score -= 15;
  if (acwrHigh) score -= 10;
  if (monotonyHigh) score -= 10;
  score -= Math.min(s.wellness_red_flags_7d * 5, 15);
  score = Math.max(0, Math.min(100, score));

  // ── Category cascade (first match wins for primary_reason) ────────
  if (unavailableState || hasSevereInjury) {
    category = "unavailable";
    reason = hasSevereInjury
      ? `Severe injury (${activeInjury?.severity ?? "severe"})`
      : `Availability state: ${s.current_state}`;
  } else if (modifiedState || activeInjury || highCorrective) {
    category = "limited";
    reason = modifiedState
      ? "Modified training"
      : activeInjury
        ? "Active injury"
        : "High corrective non-compliance";
  } else if (recoveringInjury || acwrHigh || monotonyHigh || s.wellness_red_flags_7d >= 2) {
    category = "monitor";
    if (recoveringInjury) reason = "Injury recovering";
    else if (acwrHigh) reason = `High ACWR (${s.acwr})`;
    else if (monotonyHigh) reason = `High monotony (${s.monotony})`;
    else reason = `${s.wellness_red_flags_7d} wellness red flags in 7d`;
  }

  // ── Risk indicator badges (advisory) ──────────────────────────────
  if (acwrHigh) {
    indicators.push({
      key: "acwr",
      label: "High ACWR",
      level: s.acwr! > 2 ? "high" : "moderate",
      detail: `ACWR ${s.acwr}`,
    });
  }
  if (monotonyHigh) {
    indicators.push({
      key: "monotony",
      label: "High monotony",
      level: "moderate",
      detail: `Monotony ${s.monotony}`,
    });
  }
  if (activeInjury) {
    indicators.push({
      key: "active_injury",
      label: "Active injury",
      level: hasSevereInjury ? "high" : "moderate",
      detail: activeInjury.severity,
    });
  }
  if (highCorrective) {
    indicators.push({
      key: "corrective",
      label: "Low corrective compliance",
      level: "high",
    });
  }
  if (s.wellness_red_flags_7d >= 2) {
    indicators.push({
      key: "wellness",
      label: "Wellness red flags",
      level: s.wellness_red_flags_7d >= 4 ? "high" : "moderate",
      detail: `${s.wellness_red_flags_7d} in 7d`,
    });
  }

  return { category, score, primary_reason: reason, indicators };
}

// ── Load math (identical rules to srpe.functions.ts) ─────────────────

export function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

export function computeAcwr(acute7d: number, chronic28d: number): number | null {
  if (chronic28d <= 0) return null;
  const chronicDaily = chronic28d / 28;
  const acuteDaily = acute7d / 7;
  if (chronicDaily <= 0) return null;
  return Math.round((acuteDaily / chronicDaily) * 100) / 100;
}

export function computeMonotony(daily: number[]): number | null {
  const n = daily.length;
  if (n < 2) return null;
  const mean = daily.reduce((a, b) => a + b, 0) / n;
  if (mean <= 0) return null;
  const variance = daily.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / n;
  const stdev = Math.sqrt(variance);
  if (stdev <= 0) return null;
  return Math.round((mean / stdev) * 100) / 100;
}

/** Aggregate acute/chronic/monotony/strain from a series of daily loads. */
export function computeLoadFromDaily(dailyByDate: Map<string, number>): {
  acute: number;
  chronic: number;
  acwr: number | null;
  monotony: number | null;
  strain: number | null;
  risk_level: "low" | "moderate" | "high";
  daily: Array<{ date: string; load: number }>;
} {
  const cutoff7 = isoDaysAgo(6);
  const cutoff28 = isoDaysAgo(27);
  let acute = 0;
  let chronic = 0;
  for (const [d, load] of dailyByDate) {
    if (d >= cutoff28) chronic += load;
    if (d >= cutoff7) acute += load;
  }
  const last7: number[] = [];
  const daily: Array<{ date: string; load: number }> = [];
  for (let i = 27; i >= 0; i--) {
    const d = isoDaysAgo(i);
    const load = Math.round((dailyByDate.get(d) ?? 0) * 100) / 100;
    daily.push({ date: d, load });
    if (i <= 6) last7.push(load);
  }
  const monotony = computeMonotony(last7);
  const acwr = computeAcwr(acute, chronic);
  const strain = monotony !== null ? Math.round(acute * monotony * 100) / 100 : null;

  let risk_level: "low" | "moderate" | "high" = "low";
  if (acwr !== null && (acwr < 0.8 || acwr > 1.5)) risk_level = "moderate";
  if (acwr !== null && acwr > 2) risk_level = "high";
  if (monotony !== null && monotony >= 2 && risk_level === "low") risk_level = "moderate";

  return {
    acute: Math.round(acute),
    chronic: Math.round(chronic),
    acwr,
    monotony,
    strain,
    risk_level,
    daily,
  };
}

/* -------------------- Rule-based squad insights -------------------- */

export type SquadInsightSeverity = "info" | "warning" | "critical";
export type SquadInsightCategory =
  | "load"
  | "wellness"
  | "injury"
  | "corrective"
  | "availability";

export type SquadInsight = {
  id: string;
  category: SquadInsightCategory;
  severity: SquadInsightSeverity;
  message: string;
};

export type SquadInsightInput = {
  totals: { available: number; monitor: number; limited: number; unavailable: number };
  load: {
    high_acwr_players: number;
    high_monotony_players: number;
    spike_players: number;
  };
  wellness: { red_flag_players_7d: number };
  injuries: {
    active_players: number;
    concentrated_positions: Array<{ position: string | null; count: number }>;
  };
  corrective: { low_compliance_players: number };
};

function plural(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** Deterministic, rule-based insights derived only from already-computed metrics. */
export function buildSquadInsights(x: SquadInsightInput): SquadInsight[] {
  const out: SquadInsight[] = [];

  if (x.totals.unavailable > 0) {
    out.push({
      id: "availability.unavailable",
      category: "availability",
      severity: "critical",
      message: `${plural(x.totals.unavailable, "player is", "players are")} currently unavailable.`,
    });
  }
  if (x.injuries.active_players > 0) {
    out.push({
      id: "injury.active",
      category: "injury",
      severity: x.injuries.active_players >= 3 ? "critical" : "warning",
      message: `${plural(x.injuries.active_players, "player", "players")} currently ${
        x.injuries.active_players === 1 ? "has" : "have"
      } an active injury.`,
    });
  }
  if (x.totals.limited > 0) {
    out.push({
      id: "availability.limited",
      category: "availability",
      severity: "warning",
      message: `${plural(x.totals.limited, "player is", "players are")} on limited availability.`,
    });
  }
  if (x.load.high_acwr_players > 0) {
    out.push({
      id: "load.high_acwr",
      category: "load",
      severity: "warning",
      message: `${plural(x.load.high_acwr_players, "player", "players")} currently ${
        x.load.high_acwr_players === 1 ? "has" : "have"
      } ACWR above 1.5.`,
    });
  }
  if (x.load.spike_players > 0) {
    out.push({
      id: "load.spike",
      category: "load",
      severity: "warning",
      message: `${plural(x.load.spike_players, "player", "players")} show${
        x.load.spike_players === 1 ? "s" : ""
      } an acute training-load spike (acute > chronic × 1.5).`,
    });
  }
  if (x.wellness.red_flag_players_7d > 0) {
    out.push({
      id: "wellness.red_flags",
      category: "wellness",
      severity: "warning",
      message: `${plural(x.wellness.red_flag_players_7d, "player", "players")} recorded wellness red flags in the last 7 days.`,
    });
  }
  if (x.corrective.low_compliance_players > 0) {
    out.push({
      id: "corrective.low_compliance",
      category: "corrective",
      severity: "warning",
      message: `${plural(x.corrective.low_compliance_players, "player", "players")} ${
        x.corrective.low_compliance_players === 1 ? "has" : "have"
      } high corrective-compliance risk.`,
    });
  }
  if (x.load.high_monotony_players > 0) {
    out.push({
      id: "load.monotony",
      category: "load",
      severity: "info",
      message: `${plural(x.load.high_monotony_players, "player", "players")} ${
        x.load.high_monotony_players === 1 ? "has" : "have"
      } training monotony above 2.`,
    });
  }

  const top = x.injuries.concentrated_positions[0];
  const next = x.injuries.concentrated_positions[1];
  if (
    top &&
    top.position &&
    top.position !== "Unassigned" &&
    top.count >= 2 &&
    (!next || next.count < top.count)
  ) {
    out.push({
      id: "injury.concentration",
      category: "injury",
      severity: "info",
      message: `${top.position} currently accounts for the highest injury concentration (${plural(top.count, "player", "players")}).`,
    });
  }

  const order: Record<SquadInsightSeverity, number> = { critical: 0, warning: 1, info: 2 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}
