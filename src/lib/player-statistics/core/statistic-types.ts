// Phase 14A.2 — Player Statistics Engine
//
// Type-only module. Kept side-effect free so it can be imported from
// calculators, the registry, and consumers without pulling engine code.

// ---------- Source data (mirrors DB rows this engine understands) ----------

export type MatchCompetitionType =
  | "league"
  | "cup"
  | "friendly"
  | "tournament"
  | "training_match";

export type MatchVenueType = "home" | "away" | "neutral";

export interface StatisticMatchRow {
  id: string;
  kickoff_at: string; // ISO
  season_id: string | null;
  competition_type: MatchCompetitionType | string;
  competition_name: string | null;
  venue_type: MatchVenueType | string;
  duration_minutes: number | null;
  abandoned?: boolean | null;
}

export interface StatisticParticipationRow {
  match_id: string;
  player_id: string;
  is_starter: boolean;
  minute_in: number;
  minute_out: number | null;
  minutes_played: number;
  position: string | null;
  is_captain: boolean;
}

export interface StatisticEventRow {
  id: string;
  match_id: string;
  minute?: number | null;
  second?: number | null;
  parent_event_id?: string | null;
  player_id: string | null;
  related_player_id: string | null;
  event_type: string;
  outcome: string;
  tags?: string[] | null;
  x_start?: number | null;
  y_start?: number | null;
}

export interface PlayerStatisticsDataset {
  matches: StatisticMatchRow[];
  participations: StatisticParticipationRow[];
  events: StatisticEventRow[];
}

// ---------- Filters ----------
//
// A single, reusable shape used for both player-level and squad-level scopes.
// Every field is optional; omission means "no filter".

export interface StatisticFilters {
  season_id?: string | string[];
  competition_type?: string | string[];
  venue_type?: MatchVenueType | MatchVenueType[];
  official_only?: boolean; // excludes friendly + training_match
  date_from?: string; // ISO (inclusive)
  date_to?: string; // ISO (inclusive)
}

// ---------- Result ----------

export type StatisticCategory =
  | "participation"
  | "attacking"
  | "creation"
  | "defensive"
  | "other";

export interface StatisticResult {
  id: string;
  label: string;
  category: StatisticCategory;
  raw: number;
  per90: number | null; // null when totalMinutes = 0
  unit?: string;
}

// ---------- Context ----------
//
// The engine assembles one context per player (or per squad member) from the
// raw dataset + filters. Calculators receive the context and return a
// numeric raw value; the engine handles per-90 normalisation uniformly.

export interface PlayerStatisticContext {
  playerId: string;
  filters: StatisticFilters;
  matches: StatisticMatchRow[]; // matches this player participated in, filtered
  participations: StatisticParticipationRow[]; // this player's rows, filtered
  events: StatisticEventRow[]; // events involving this player, filtered
  totalMinutes: number;
}

// ---------- Calculator ----------
//
// A calculator is a pure function of PlayerStatisticContext → number. The
// engine wraps its return value in a StatisticResult and applies per-90.
// A calculator may opt out of per-90 (e.g. minutes_per_match) via
// `per90: false`.

export interface StatisticCalculator {
  id: string;
  label: string;
  category: StatisticCategory;
  description?: string;
  unit?: string;
  /**
   * When false, the engine sets `per90` to null on the result.
   * Defaults to true (raw counting stats scale to per-90 minutes).
   */
  per90?: boolean;
  compute: (ctx: PlayerStatisticContext) => number;
}
