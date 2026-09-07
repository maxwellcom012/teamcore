// AI Tactical Match Report — MatchAnalysisSummary builder (pure, client-safe).
//
// Builds the ONE structured object the AI consumes. Reads exclusively from
// an already-completed AnalysisWorkspace (analytics metrics, intelligence
// findings, coach insights, tactical profiles, report sections) plus match
// metadata and a player-name map supplied by the caller.
//
// HARD RULES honored here:
//  - never recalculate a metric — values are copied from MetricResult
//  - never touch raw tagged events
//  - no I/O, no React, no engine imports beyond types

import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import { isHeuristicMetric } from "@/lib/analytics/core/metric-readers";
import type { MetricResult } from "@/lib/analytics/core/metric-result";

// -- Public shape --------------------------------------------------------------

export interface SummaryMatchInfo {
  opponent: string | null;
  competition: string | null;
  matchDate: string | null;
  venue: string | null;
  homeAway: string | null;
  goalsFor: number | null;
  goalsAgainst: number | null;
  status: string | null;
}

export interface SummaryMetric {
  id: string;
  label: string;
  total: number;
  successful?: number;
  /** 0–100 percentage, rounded. */
  successRatePct?: number;
  value?: number;
  /** True when the metric is an approximation (single-team data limits). */
  estimated?: boolean;
}

export interface SummaryProfile {
  title: string;
  style: string;
  description: string;
  category: string;
  confidence: number;
}

export interface SummaryFinding {
  title: string;
  summary: string;
  confidence: number;
}

export interface SummaryInsight {
  title: string;
  summary: string;
  recommendation: string;
  priority: string;
}

export interface SummaryPlayer {
  name: string;
  /** Net involvement score derived from existing per-player breakdowns. */
  score: number;
  /** Per-metric contributions that produced the score, e.g. "Key passes: 4". */
  highlights: string[];
}

export interface SummaryReportSection {
  title: string;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
}

export interface MatchAnalysisSummary {
  match: SummaryMatchInfo;
  teamIdentity: SummaryProfile[];
  themes: {
    buildUp: SummaryMetric[];
    progression: SummaryMetric[];
    attacking: SummaryMetric[];
    defensive: SummaryMetric[];
    transition: SummaryMetric[];
    possession: SummaryMetric[];
    pressing: SummaryMetric[];
    channels: SummaryMetric[];
    setPieces: SummaryMetric[];
  };
  keyStatistics: SummaryMetric[];
  bestPlayers: SummaryPlayer[];
  weakestPlayers: SummaryPlayer[];
  teamPatterns: SummaryFinding[];
  strengths: SummaryFinding[];
  weaknesses: SummaryFinding[];
  warnings: SummaryFinding[];
  coachInsights: SummaryInsight[];
  reportSections: SummaryReportSection[];
}

// -- Theme bucketing -----------------------------------------------------------
//
// Metrics already carry stable ids; bucket by id keyword. A metric may appear
// in several themes — the AI is told themes overlap by design.

type ThemeKey = keyof MatchAnalysisSummary["themes"];

const THEME_MATCHERS: Record<ThemeKey, RegExp> = {
  buildUp: /build_up|starting_height|goalkeeper_involvement/,
  progression:
    /progressi|line_breaking|ball_advancement|territory|forward_|vertical|switches|field_tilt|into_final_third|into_penalty_area|directness/,
  attacking:
    /shot|chance|key_pass|assist|cross|through_ball|cut_back|final_third|penalty_area|wing_attacks|central_attacks|dangerous|goal_creating|fast_attack/,
  defensive:
    /tackle|interception|clearance|block|defensive|recover|forced_turnover|compactness|duel/,
  transition: /transition|counter/,
  possession: /possession/,
  pressing: /press/,
  channels: /left_side|right_side|half_space|central_|wide_|wing_/,
  setPieces: /set_piece/,
};

const MAX_PER_THEME = 40;

// Headline numbers for the "Key Statistics" bucket — included when present.
const KEY_STAT_IDS = [
  "possession_pct",
  "total_passes",
  "successful_passes",
  "pass_accuracy",
  "forward_passes",
  "progressive_passes",
  "key_passes",
  "assists",
  "crosses",
  "through_balls",
  "final_third_entries",
  "penalty_area_entries",
  "shot_creating_actions",
  "goal_creating_actions",
  "possessions_ending_with_shot",
  "tackles",
  "interceptions",
  "clearances",
  "blocks",
  "recoveries",
  "counter_presses",
  "counter_attacks",
  "field_tilt",
  "set_piece_chances",
] as const;

// -- Player ranking ------------------------------------------------------------
//
// Ranks players using ONLY the per-player breakdowns already attached to
// computed metrics. Positive contribution metrics minus wastage metrics.

const POSITIVE_PLAYER_METRICS = [
  "progressive_passes",
  "key_passes",
  "assists",
  "pre_assists",
  "shot_creating_actions",
  "goal_creating_actions",
  "recoveries",
  "tackles",
  "interceptions",
  "forward_passes",
] as const;

const NEGATIVE_PLAYER_METRICS = ["unsuccessful_passes", "build_up_failures"] as const;

const MAX_PLAYER_HIGHLIGHTS = 6;

// -- Builder -------------------------------------------------------------------

function toSummaryMetric(m: MetricResult): SummaryMetric {
  const out: SummaryMetric = { id: m.metricId, label: m.label, total: m.total };
  if (m.successful !== undefined) out.successful = m.successful;
  if (m.successRate !== undefined) out.successRatePct = Math.round(m.successRate * 100);
  if (m.value !== undefined) out.value = Math.round(m.value * 100) / 100;
  if (isHeuristicMetric(m)) out.estimated = true;
  return out;
}

const PRIORITY_RANK: Record<string, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function buildMatchAnalysisSummary(
  workspace: AnalysisWorkspace,
  match: SummaryMatchInfo,
  playerNames: ReadonlyMap<string, string>,
): MatchAnalysisSummary {
  const metrics = workspace.analytics?.metrics ?? [];
  const findings = workspace.intelligence?.findings ?? [];
  const insights = workspace.coachInsights?.insights ?? [];
  const profiles = workspace.profiles?.profiles ?? [];
  const sections = workspace.report?.sections ?? [];

  // Themes — bucket the same metric objects, never recompute.
  const themes = {} as MatchAnalysisSummary["themes"];
  for (const key of Object.keys(THEME_MATCHERS) as ThemeKey[]) {
    themes[key] = metrics
      .filter((m) => THEME_MATCHERS[key].test(m.metricId))
      .slice(0, MAX_PER_THEME)
      .map(toSummaryMetric);
  }

  // Key statistics — fixed headline list, in canonical order.
  const byId = new Map(metrics.map((m) => [m.metricId, m]));
  const keyStatistics = KEY_STAT_IDS.map((id) => byId.get(id))
    .filter((m): m is MetricResult => m !== undefined)
    .map(toSummaryMetric);

  // Player ranking from existing breakdowns.
  const scores = new Map<string, { score: number; highlights: string[] }>();
  const contribute = (metricIds: readonly string[], sign: 1 | -1) => {
    for (const id of metricIds) {
      const m = byId.get(id);
      if (!m?.breakdownByPlayer) continue;
      for (const row of m.breakdownByPlayer) {
        const name = playerNames.get(row.key);
        if (!name) continue; // never leak raw ids to the AI
        const entry = scores.get(row.key) ?? { score: 0, highlights: [] };
        entry.score += sign * row.total;
        if (row.total > 0 && entry.highlights.length < MAX_PLAYER_HIGHLIGHTS) {
          entry.highlights.push(`${m.label}: ${row.total}`);
        }
        scores.set(row.key, entry);
      }
    }
  };
  contribute(POSITIVE_PLAYER_METRICS, 1);
  contribute(NEGATIVE_PLAYER_METRICS, -1);

  const toPlayer = (name: string, e: { score: number; highlights: string[] }): SummaryPlayer => ({
    name,
    score: Math.round(e.score),
    highlights: e.highlights,
  });
  const named = [...scores.entries()].map(([pid, e]) => ({
    name: playerNames.get(pid)!,
    e,
  }));
  named.sort((a, b) => b.e.score - a.e.score);
  const bestPlayers = named.slice(0, 3).map((p) => toPlayer(p.name, p.e));
  const weakestPlayers = named
    .slice(-3)
    .reverse()
    .map((p) => toPlayer(p.name, p.e));

  // Findings → patterns / strengths / weaknesses / warnings.
  const toFinding = (f: (typeof findings)[number]): SummaryFinding => ({
    title: f.title,
    summary: f.summary,
    confidence: f.confidence,
  });
  const teamPatterns = findings
    .filter((f) => f.category === "tendency" || f.category === "style")
    .map(toFinding);
  const strengths = findings.filter((f) => f.category === "strength").map(toFinding);
  const weaknesses = findings.filter((f) => f.category === "weakness").map(toFinding);
  const warnings = findings.filter((f) => f.category === "warning").map(toFinding);

  // Coach insights — highest priority first, capped.
  const coachInsights = [...insights]
    .sort(
      (a, b) =>
        (PRIORITY_RANK[String(b.priority).toLowerCase()] ?? 0) -
        (PRIORITY_RANK[String(a.priority).toLowerCase()] ?? 0),
    )
    .slice(0, 8)
    .map((i) => ({
      title: i.title,
      summary: i.summary,
      recommendation: i.recommendation,
      priority: String(i.priority),
    }));

  return {
    match,
    teamIdentity: profiles.map((p) => ({
      title: p.title,
      style: p.style,
      description: p.description,
      category: String(p.category),
      confidence: p.confidence,
    })),
    themes,
    keyStatistics,
    bestPlayers,
    weakestPlayers,
    teamPatterns,
    strengths,
    weaknesses,
    warnings,
    coachInsights,
    reportSections: sections.map((s) => ({
      title: s.title,
      summary: s.summary,
      strengths: s.strengths.slice(0, 3),
      weaknesses: s.weaknesses.slice(0, 3),
      recommendations: s.recommendations.slice(0, 3),
    })),
  };
}
