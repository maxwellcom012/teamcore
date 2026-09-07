// Phase 14A.3 — Team Statistics Engine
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

// ---------- Source data ----------

export interface TeamStatisticMatchRow {
  id: string;
  kickoff_at: string; // ISO
  season_id: string | null;
  competition_type: MatchCompetitionType | string;
  competition_name: string | null;
  venue_type: MatchVenueType | string;
  duration_minutes: number | null;
  score_own: number | null;
  score_opponent: number | null;
  status?: string | null;
  abandoned?: boolean | null;
}

export interface TeamStatisticParticipationRow {
  match_id: string;
  player_id: string;
  minutes_played: number;
}

export interface TeamStatisticEventRow {
  id: string;
  match_id: string;
  minute?: number | null;
  second?: number | null;
  parent_event_id?: string | null;
  player_id: string | null;
  event_type: string;
  outcome: string;
  side: string; // "own" | "opponent"
  tags?: string[] | null;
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
}

// ---------- Result ----------

export type TeamStatisticCategory =
  | "participation"
  | "scoring"
  | "attacking"
  | "defensive"
  | "possession"
  | "other";

export interface TeamStatisticResult {
  id: string;
  label: string;
  category: TeamStatisticCategory;
  raw: number;
  perMatch: number | null; // null when totalMatches = 0
  unit?: string;
}

// ---------- Context ----------

export interface TeamStatisticContext {
  filters: TeamStatisticFilters;
  matches: TeamStatisticMatchRow[]; // matches passing filters
  events: TeamStatisticEventRow[]; // events on those matches
  participations: TeamStatisticParticipationRow[]; // participations on those matches
  totalMatches: number;
}

// ---------- Calculator ----------

export interface TeamStatisticCalculator {
  id: string;
  label: string;
  category: TeamStatisticCategory;
  description?: string;
  unit?: string;
  /**
   * When false, the engine sets `perMatch` to null on the result (for values
   * that are themselves ratios/percentages, e.g. win %).
   */
  perMatch?: boolean;
  compute: (ctx: TeamStatisticContext) => number;
}
