// Player Analysis — analytical profile (pure).
//
// Turns the already-computed, position-normalized radar scores into a short
// descriptive summary plus Key Strengths / Development Areas.
//
// Everything here is DERIVED, never invented:
//  - every claim uses the player's own position template (a centre back is
//    only ever read against centre-back axes);
//  - a claim needs a cohort benchmark (`basis === "cohort"`) and a sufficient
//    sample (minutes + attempts), otherwise it is withheld;
//  - unreliable / low-sample ratio metrics are never used as evidence;
//  - wording is analytical and descriptive, no scouting hyperbole and no
//    negative labels such as "bad".
//
// The output also carries the drill-down target for each claim, so a metric can
// open the matching event map (statistic → spatial pattern → event → video).

import type { PositionTemplate } from "./templates";
import type { RadarScore } from "./normalize";
import { MIN_COHORT_MINUTES, MIN_COHORT_SIZE } from "./normalize";
import type { PlayerAnalysis } from "./types";

/** Minutes below which no comparative claim is made at all. */
export const PROFILE_MIN_MINUTES = MIN_COHORT_MINUTES;

/**
 * Minimum cohort values behind an axis before a comparative claim is made.
 * One more than MIN_COHORT_SIZE so a min–max scale built from the smallest
 * possible cohort cannot alone produce a strength or a development area.
 */
export const PROFILE_MIN_COHORT = MIN_COHORT_SIZE + 1;

/** Cohort score at or above which an axis counts as a strength. */
export const STRENGTH_SCORE = 68;
/** Cohort score at or below which an axis counts as a development area. */
export const DEVELOPMENT_SCORE = 35;

export type InsightCategory =
  | "progression"
  | "creation"
  | "defensive"
  | "security"
  | "aerial"
  | "attacking"
  | "distribution";

export const CATEGORY_LABEL: Record<InsightCategory, string> = {
  progression: "Progression",
  creation: "Creation",
  defensive: "Defensive Contribution",
  security: "Ball Security",
  aerial: "Aerial Ability",
  attacking: "Attacking Output",
  distribution: "Distribution",
};

/** Which event map + filter shows the raw actions behind a metric. */
export interface MetricDrilldown {
  mapId: string;
  filterId: string;
}

export const METRIC_DRILLDOWN: Record<string, MetricDrilldown> = {
  // Passing family
  total_passes: { mapId: "passing", filterId: "all" },
  pass_accuracy: { mapId: "passing", filterId: "all" },
  progressive_passes: { mapId: "passing", filterId: "progressive" },
  forward_passes: { mapId: "passing", filterId: "forward" },
  final_third_passes: { mapId: "passing", filterId: "final_third" },
  key_passes: { mapId: "passing", filterId: "key" },
  chances_created: { mapId: "passing", filterId: "key" },
  assists: { mapId: "passing", filterId: "key" },
  through_balls: { mapId: "passing", filterId: "through" },
  crosses: { mapId: "passing", filterId: "cross" },
  cross_accuracy: { mapId: "passing", filterId: "cross" },
  long_balls: { mapId: "passing", filterId: "long" },
  long_ball_accuracy: { mapId: "passing", filterId: "long" },
  goal_kicks: { mapId: "passing", filterId: "long" },
  // Shooting
  goals: { mapId: "shots", filterId: "goals" },
  shots: { mapId: "shots", filterId: "all" },
  shots_on_target: { mapId: "shots", filterId: "on_target" },
  shot_accuracy: { mapId: "shots", filterId: "all" },
  // Defensive
  tackles: { mapId: "defensive", filterId: "tackles" },
  interceptions: { mapId: "defensive", filterId: "interceptions" },
  clearances: { mapId: "defensive", filterId: "clearances" },
  blocks: { mapId: "defensive", filterId: "blocks" },
  defensive_actions: { mapId: "defensive", filterId: "all" },
  possession_won: { mapId: "defensive", filterId: "possession_won" },
  turnovers_won: { mapId: "defensive", filterId: "turnovers_won" },
  // Attacking carries
  successful_dribbles: { mapId: "attacking", filterId: "dribbles_ok" },
  dribble_success: { mapId: "attacking", filterId: "dribbles" },
  box_touches: { mapId: "attacking", filterId: "box_touches" },
};

const METRIC_CATEGORY: Record<string, InsightCategory> = {
  progressive_passes: "progression",
  forward_passes: "progression",
  final_third_passes: "progression",
  successful_dribbles: "progression",
  dribble_success: "progression",
  key_passes: "creation",
  chances_created: "creation",
  through_balls: "creation",
  crosses: "creation",
  cross_accuracy: "creation",
  assists: "creation",
  tackles: "defensive",
  interceptions: "defensive",
  clearances: "defensive",
  blocks: "defensive",
  defensive_actions: "defensive",
  possession_won: "defensive",
  turnovers_won: "defensive",
  saves: "defensive",
  pass_accuracy: "security",
  long_ball_accuracy: "distribution",
  long_balls: "distribution",
  total_passes: "distribution",
  goal_kicks: "distribution",
  aerial_duel_success: "aerial",
  duel_success: "aerial",
  goals: "attacking",
  shots: "attacking",
  shots_on_target: "attacking",
  shot_accuracy: "attacking",
  box_touches: "attacking",
};

export interface ProfileInsight {
  metricId: string;
  metricLabel: string
  category: InsightCategory;
  categoryLabel: string;
  /** 0–100 cohort score for the axis. */
  score: number;
  /** Analytical sentence shown to the user. */
  text: string;
  /** Raw / per-90 evidence line. */
  evidence: string;
  drilldown?: MetricDrilldown;
}

export type ProfileConfidence = "sufficient" | "limited_sample" | "no_benchmark";

export interface PlayerProfile {
  /** Descriptive summary built from the player's own metrics. */
  summary: string;
  strengths: ProfileInsight[];
  developments: ProfileInsight[];
  confidence: ProfileConfidence;
  /** Plain-language reason for the confidence level (tooltip text). */
  confidenceNote: string;
  /** Template used for interpretation — position context is mandatory. */
  templateLabel: string;
}

const pct = (n: number) => `${Math.round(n)}`;

/** A score is only usable when it is benchmarked and reliably tagged. */
function usable(s: RadarScore): boolean {
  if (s.score == null || !Number.isFinite(s.score)) return false;
  if (s.basis !== "cohort") return false; // reference ceilings are not a cohort claim
  if (s.cohortSize < PROFILE_MIN_COHORT) return false; // too few peers to compare
  if (s.reliability === "unreliable" || s.reliability === "unavailable") return false;
  if (s.lowSample) return false;
  return true;
}

function evidenceLine(s: RadarScore): string {
  if (s.kind === "percent") return `${(s.raw ?? 0).toFixed(1)}% · cohort score ${pct(s.score!)}`;
  if (s.per90 != null)
    return `${s.per90.toFixed(2)} per 90 (${Math.round(s.raw ?? 0)} total) · cohort score ${pct(s.score!)}`;
  return `${(s.raw ?? 0).toFixed(1)} · cohort score ${pct(s.score!)}`;
}

function categoryOf(metricId: string): InsightCategory {
  return METRIC_CATEGORY[metricId] ?? "attacking";
}

function strengthText(s: RadarScore): string {
  const cat = CATEGORY_LABEL[categoryOf(s.metricId)];
  const band = s.score! >= 85 ? "Clearly above" : "Above";
  return `${band} cohort level for ${s.label.toLowerCase()} — ${cat.toLowerCase()} is a consistent part of this profile.`;
}

function developmentText(s: RadarScore): string {
  const cat = CATEGORY_LABEL[categoryOf(s.metricId)];
  return `Below cohort level in ${s.label.toLowerCase()} — limited ${cat.toLowerCase()} relative to players in the same role.`;
}

/**
 * Descriptive summary. Each clause is anchored to a scored axis, so the text
 * cannot describe a pattern the data does not support.
 */
function buildSummary(
  player: PlayerAnalysis,
  strengths: ProfileInsight[],
  developments: ProfileInsight[],
  template: PositionTemplate,
): string {
  if (player.minutes < PROFILE_MIN_MINUTES) {
    return `Only ${Math.round(player.minutes)} minutes recorded in this scope — not enough playing time to describe a reliable ${template.label.toLowerCase()} profile.`;
  }
  if (strengths.length === 0 && developments.length === 0) {
    return `Balanced ${template.label.toLowerCase()} output: no axis separates far enough from the squad cohort in this scope to call out a distinct pattern.`;
  }

  const uniqueCats = (list: ProfileInsight[]) => {
    const seen = new Set<InsightCategory>();
    const out: ProfileInsight[] = [];
    for (const i of list) {
      if (seen.has(i.category)) continue;
      seen.add(i.category);
      out.push(i);
    }
    return out;
  };

  const parts: string[] = [];
  const topStrengths = uniqueCats(strengths).slice(0, 2);
  if (topStrengths.length > 0) {
    parts.push(
      `${topStrengths
        .map((s) => `${s.score >= 85 ? "high" : "strong"} ${s.categoryLabel.toLowerCase()}`)
        .join(" and ")}`,
    );
  }
  const topDev = uniqueCats(developments)[0];
  if (topDev) {
    parts.push(`lower ${topDev.categoryLabel.toLowerCase()} than the position cohort`);
  }

  const lead = `${template.label} profile over ${Math.round(player.minutes)} minutes in ${player.matches} match${player.matches === 1 ? "" : "es"}:`;
  return `${lead} ${parts.join(", with ")}.`;
}

export function buildPlayerProfile(
  player: PlayerAnalysis,
  template: PositionTemplate,
  scores: RadarScore[],
): PlayerProfile {
  const enoughMinutes = player.minutes >= PROFILE_MIN_MINUTES;
  const pool = enoughMinutes ? scores.filter(usable) : [];

  const toInsight = (s: RadarScore, mode: "strength" | "development"): ProfileInsight => {
    const category = categoryOf(s.metricId);
    return {
      metricId: s.metricId,
      metricLabel: s.label,
      category,
      categoryLabel: CATEGORY_LABEL[category],
      score: s.score!,
      text: mode === "strength" ? strengthText(s) : developmentText(s),
      evidence: evidenceLine(s),
      drilldown: METRIC_DRILLDOWN[s.metricId],
    };
  };

  // One claim per category, best axis first — three categories beat three
  // views of the same behaviour.
  const pickPerCategory = (
    list: RadarScore[],
    mode: "strength" | "development",
  ): ProfileInsight[] => {
    const best = new Map<InsightCategory, RadarScore>();
    for (const s of list) {
      const cat = categoryOf(s.metricId);
      const cur = best.get(cat);
      if (!cur) best.set(cat, s);
      else if (mode === "strength" ? s.score! > cur.score! : s.score! < cur.score!)
        best.set(cat, s);
    }
    return [...best.values()]
      .sort((a, b) => (mode === "strength" ? b.score! - a.score! : a.score! - b.score!))
      .slice(0, 3)
      .map((s) => toInsight(s, mode));
  };

  const strengths = pickPerCategory(
    pool.filter((s) => s.score! >= STRENGTH_SCORE),
    "strength",
  );
  const developments = pickPerCategory(
    pool.filter((s) => s.score! <= DEVELOPMENT_SCORE),
    "development",
  );

  let confidence: ProfileConfidence = "sufficient";
  let confidenceNote =
    `Interpreted against the ${template.label.toLowerCase()} cohort under the active filters ` +
    `(${Math.round(player.minutes)} minutes, ${player.matches} matches).`;
  if (!enoughMinutes) {
    confidence = "limited_sample";
    confidenceNote = `Limited sample: ${Math.round(player.minutes)} minutes recorded, below the ${PROFILE_MIN_MINUTES}-minute threshold used for comparative claims.`;
  } else if (pool.length === 0) {
    confidence = "no_benchmark";
    confidenceNote =
      `No cohort benchmark available: fewer than ${PROFILE_MIN_COHORT} players in this position template meet the ${PROFILE_MIN_MINUTES}-minute threshold under the active filters, so no axis is compared.`;
  }

  return {
    summary: buildSummary(player, strengths, developments, template),
    strengths,
    developments,
    confidence,
    confidenceNote,
    templateLabel: template.label,
  };
}
