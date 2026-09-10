// Phase 14A.3 / Phase 8.2 — Team Statistics Engine
//
// Type-only module. Side-effect free. Mirrors the shape of player-statistics
// but scoped to the team as a whole rather than to a single player.

export type MatchCompetitionType =
  | "league"
  | "cup"
  | "friendly"
  | "tournament"
  | "training_match";

export type MatchVenueType = "home" | "away" | "neutral";

/** JSON-shaped tagged context stored alongside an event. Never inferred. */
export type TaggedMetadataValue =
  | string
  | number
  | boolean
  | null
  | TaggedMetadataValue[]
  | { [key: string]: TaggedMetadataValue };

export type TaggedMetadata = { [key: string]: TaggedMetadataValue };

// ---------- Source data ----------

export interface TeamStatisticMatchRow {
  id: string;
  kickoff_at: string; // ISO
  season_id: string | null;
  competition_type: MatchCompetitionType | string;
  competition_name: string | null;
  opponent_name?: string | null;
  venue_type: MatchVenueType | string;
  duration_minutes: number | null;
  score_own: number | null;
  score_opponent: number | null;
  status?: string | null;
  abandoned?: boolean | null;
  /** Analyst-stored attacking direction per period, e.g. { first_half: "left" }. */
  attack_direction?: Record<string, "left" | "right"> | null;
}

export interface TeamStatisticParticipationRow {
  match_id: string;
  player_id: string;
  minutes_played: number;
}

export interface TeamStatisticEventRow {
  id: string;
  match_id: string;
  period?: string | null;
  minute?: number | null;
  second?: number | null;
  parent_event_id?: string | null;
  player_id: string | null;
  related_player_id?: string | null;
  /** Tagged possession this action belonged to, when the analyst tagged one. */
  possession_id?: string | null;
  event_type: string;
  outcome: string;
  side: string; // "own" | "opponent"
  tags?: string[] | null;
  /** Raw 0–100 tagging coordinates; the engine orients them on read. */
  x_start?: number | null;
  y_start?: number | null;
  x_end?: number | null;
  y_end?: number | null;
  body_part?: string | null;
  set_piece?: string | null;
  shot_type?: string | null;
  /** Structured tagged context (e.g. conceded-goal cause). Read-only. */
  metadata?: TaggedMetadata | null;
}

export interface TeamStatisticsDataset {
  matches: TeamStatisticMatchRow[];
  participations: TeamStatisticParticipationRow[];
  events: TeamStatisticEventRow[];
}

// ---------- Filters ----------
//
// Superset of player-statistics filters. Every field is optional; omission
// means "no filter".

export interface TeamStatisticFilters {
  season_id?: string | string[];
  competition_type?: string | string[];
  /** Convenience shorthands over competition_type. */
  league_only?: boolean;
  cup_only?: boolean;
  friendly_only?: boolean;
  official_only?: boolean; // excludes friendly + training_match
  venue_type?: MatchVenueType | MatchVenueType[];
  home_only?: boolean;
  away_only?: boolean;
  date_from?: string; // ISO (inclusive)
  date_to?: string; // ISO (inclusive)
  /**
   * Match-status policy. By default only finished matches are aggregated:
   * scheduled, postponed, cancelled and still-running matches would otherwise
   * drag every per-match average down with partial data.
   */
  include_in_progress?: boolean;
  include_unplayed?: boolean;
  /** Restrict to specific matches (used by the match-comparison view). */
  match_ids?: string[];
}

// ---------- Result ----------

export type TeamStatisticCategory =
  | "participation"
  | "scoring"
  | "attacking"
  | "defensive"
  | "possession"
  | "passing"
  | "creation"
  | "set_piece"
  | "goalkeeping"
  | "other";

export interface TeamStatisticResult {
  id: string;
  label: string;
  category: TeamStatisticCategory;
  /**
   * null = not measurable from the tagged data (never a fabricated 0).
   */
  raw: number | null;
  perMatch: number | null; // null when totalMatches = 0 or not applicable
  /** Rate per 90 team minutes; null when the metric is itself a rate. */
  per90: number | null;
  unit?: string;
  /** Sample the value was built from, for honest reading of small samples. */
  sample?: { matches: number; events?: number };
}

// ---------- Context ----------

export interface TeamStatisticContext {
  filters: TeamStatisticFilters;
  matches: TeamStatisticMatchRow[]; // matches passing filters
  /** Events on those matches, oriented so our team always attacks +x. */
  events: TeamStatisticEventRow[];
  participations: TeamStatisticParticipationRow[]; // participations on those matches
  totalMatches: number;
  /** Team minutes actually played (sum of match durations, 90 when unknown). */
  totalMinutes: number;
}

// ---------- Calculator ----------

export interface TeamStatisticCalculator {
  id: string;
  label: string;
  category: TeamStatisticCategory;
  description?: string;
  unit?: string;
  /**
   * When false, the engine sets `perMatch`/`per90` to null on the result (for
   * values that are themselves ratios/percentages, e.g. win %).
   */
  perMatch?: boolean;
  /** null = not measurable; the engine never turns it into 0. */
  compute: (ctx: TeamStatisticContext) => number | null;
}
