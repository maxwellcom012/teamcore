// Player Match Ratings — the single canonical source for the 1.0–10.0
// per-match rating shown on the Players board and printed in the Match
// Report PDF.
//
// Pure domain module: no React, no I/O, no DB. It consumes the exact
// per-player metric counts produced by @/lib/match-player-stats (the same
// counts the Players board and the PDF tables show), plus minutes played
// and the player's position. It never re-counts events and never invents
// data: unknown minutes are treated as a full match and flagged, and every
// contribution is per-90 normalized so a 20-minute substitute is judged by
// his rate, not his raw volume.
//
// Formula (deterministic, versioned):
//   rating = clamp(6.0 + Σ contribution(metric), 1.0, 10.0)
//   contribution(metric) = clamp(per90(value) × weight × positionMultiplier,
//                                -METRIC_CAP, +METRIC_CAP)
// Weights reward decisive actions (goals, assists, chances, saves) most,
// volume actions (passes, duels) modestly, and punish possession losses and
// fouls. Position multipliers shift the balance: attackers are judged more
// on attacking output, defenders on defensive actions, goalkeepers on
// saves — so a full-back and a striker with identical counts do not get
// identical ratings.

import type { PlayerMetricValue } from "@/lib/match-player-stats";
import { positionGroup, type PositionGroup } from "@/lib/player-comparison/core/positions";

export const RATING_VERSION = "player-rating-v1";

export const RATING_BASE = 6.0;
export const RATING_MIN = 1.0;
export const RATING_MAX = 10.0;
/** No single metric may move the rating by more than this. */
const METRIC_CAP = 1.2;
/** Total movement away from the base is bounded. */
const DELTA_MIN = -5.0;
const DELTA_MAX = 4.0;
/** Below this many known minutes the sample is too small to read literally. */
export const LOW_MINUTES_THRESHOLD = 30;

type Family = "attacking" | "creation" | "defensive";

interface WeightDef {
  /** Rating points per action per 90 minutes. Negative punishes. */
  per90: number;
  family: Family;
  /** Use the successful count instead of the attempted count. */
  useSuccessful?: boolean;
}

// Keys are metric ids from @/lib/match-player-stats (PLAYER_METRICS).
const WEIGHTS: Record<string, WeightDef> = {
  goals: { per90: 1.2, family: "attacking" },
  assists: { per90: 0.8, family: "creation" },
  chances_created: { per90: 0.25, family: "creation" },
  key_passes: { per90: 0.12, family: "creation", useSuccessful: true },
  shots: { per90: 0.15, family: "attacking", useSuccessful: true }, // on-target, non-goal
  crosses: { per90: 0.06, family: "creation", useSuccessful: true },
  through_balls: { per90: 0.12, family: "creation", useSuccessful: true },
  dribbles: { per90: 0.1, family: "attacking", useSuccessful: true },
  touches_in_box: { per90: 0.05, family: "attacking" },
  tackles: { per90: 0.15, family: "defensive", useSuccessful: true },
  interceptions: { per90: 0.12, family: "defensive" },
  clearances: { per90: 0.05, family: "defensive" },
  blocks: { per90: 0.1, family: "defensive" },
  duels: { per90: 0.06, family: "defensive", useSuccessful: true },
  aerial_duels: { per90: 0.06, family: "defensive", useSuccessful: true },
  possession_won: { per90: 0.12, family: "defensive" },
  saves: { per90: 0.4, family: "defensive", useSuccessful: true },
  fouls_won: { per90: 0.05, family: "defensive" },
  possession_lost: { per90: -0.12, family: "defensive" },
  fouls_committed: { per90: -0.08, family: "defensive" },
};

/** How much each family matters per position group. */
const FAMILY_MULTIPLIER: Record<PositionGroup, Record<Family, number>> = {
  attackers: { attacking: 1.3, creation: 1.1, defensive: 0.6 },
  midfielders: { attacking: 1.0, creation: 1.2, defensive: 0.9 },
  defenders: { attacking: 0.7, creation: 0.9, defensive: 1.3 },
  goalkeepers: { attacking: 0.3, creation: 0.7, defensive: 1.5 },
  other: { attacking: 1.0, creation: 1.0, defensive: 1.0 },
};

/** Pass volume bonus: points per successful pass per 90 (small on purpose). */
const PASS_VOLUME_PER90 = 0.01;
/** Pass accuracy bonus pivots around this success rate. */
const PASS_ACCURACY_PIVOT = 0.75;
const PASS_ACCURACY_SCALE = 1.0;
/** Accuracy bonus only applies with a meaningful passing sample. */
const PASS_ACCURACY_MIN_ATTEMPTS = 10;

export type RatingBand =
  | "below_average"
  | "average"
  | "good"
  | "excellent"
  | "outstanding";

export const RATING_BAND_LABEL: Record<RatingBand, string> = {
  below_average: "Below average",
  average: "Average",
  good: "Good",
  excellent: "Excellent",
  outstanding: "Outstanding",
};

export interface PlayerMatchRating {
  /** 1.0–10.0, one decimal. */
  rating: number;
  band: RatingBand;
  /** True when known minutes are below LOW_MINUTES_THRESHOLD. */
  lowMinutes: boolean;
  /** True when minutes played were unknown and a full match was assumed. */
  minutesAssumed: boolean;
  version: typeof RATING_VERSION;
}

export function ratingBand(rating: number): RatingBand {
  if (rating < 6.0) return "below_average";
  if (rating < 7.0) return "average";
  if (rating < 8.0) return "good";
  if (rating < 9.0) return "excellent";
  return "outstanding";
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Canonical per-match rating. `counts` must come from countPlayerMetrics so
 * the rating always agrees with the numbers shown next to it.
 */
export function matchRating(
  counts: Record<string, PlayerMetricValue>,
  minutes: number | null,
  position: string | null,
): PlayerMatchRating {
  const minutesAssumed = minutes == null || minutes <= 0;
  const effMinutes = minutesAssumed ? 90 : minutes;
  const group = positionGroup(position);
  const mult = FAMILY_MULTIPLIER[group];

  let delta = 0;
  for (const [id, def] of Object.entries(WEIGHTS)) {
    const v = counts[id];
    if (!v) continue;
    const raw = def.useSuccessful ? (v.successful ?? 0) : v.attempted;
    if (raw <= 0 && def.per90 >= 0) continue;
    const per90 = (raw / effMinutes) * 90;
    delta += clamp(per90 * def.per90 * mult[def.family], -METRIC_CAP, METRIC_CAP);
  }

  // Passing volume + accuracy (creation family).
  const passes = counts["passes"];
  if (passes && passes.attempted > 0) {
    const successful = passes.successful ?? 0;
    const per90 = (successful / effMinutes) * 90;
    delta += clamp(
      per90 * PASS_VOLUME_PER90 * mult.creation,
      -METRIC_CAP,
      METRIC_CAP,
    );
    if (passes.attempted >= PASS_ACCURACY_MIN_ATTEMPTS) {
      const rate = successful / passes.attempted;
      delta += clamp(
        (rate - PASS_ACCURACY_PIVOT) * PASS_ACCURACY_SCALE * mult.creation,
        -METRIC_CAP,
        METRIC_CAP,
      );
    }
  }

  const rating = round1(clamp(RATING_BASE + clamp(delta, DELTA_MIN, DELTA_MAX), RATING_MIN, RATING_MAX));
  return {
    rating,
    band: ratingBand(rating),
    lowMinutes: !minutesAssumed && effMinutes < LOW_MINUTES_THRESHOLD,
    minutesAssumed,
    version: RATING_VERSION,
  };
}
