// Player Analysis — types.
//
// The Player Analysis system is a replacement for the old Player Compare
// concept. It derives every number from the existing persisted match data
// (`matches`, `match_participations`, `match_events`). Nothing is invented,
// hardcoded, or AI-generated.
//
// Type-only module: side-effect free so calculators, the engine and the UI
// can all import it.

export type AnalysisPeriod = "first_half" | "second_half" | "other";

/** One event row as consumed by the analysis engine (already coerced). */
export interface AnalysisEvent {
  id: string;
  match_id: string;
  player_id: string | null;
  related_player_id: string | null;
  event_type: string;
  outcome: string;
  side: string; // "own" | "opponent"
  period: string;
  minute: number;
  /** Oriented coordinates (our team always attacks to the right). */
  x_start: number | null;
  y_start: number | null;
  x_end: number | null;
  y_end: number | null;
}

export interface AnalysisMatch {
  id: string;
  kickoff_at: string;
  opponent_name: string | null;
  season_id: string | null;
  competition_type: string;
  competition_name: string | null;
  venue_type: string;
  attack_direction: Record<string, "left" | "right"> | null;
}

export interface AnalysisParticipation {
  match_id: string;
  player_id: string;
  is_starter: boolean;
  minutes_played: number;
  position: string | null;
}

export interface AnalysisPlayer {
  id: string;
  display_name: string;
  jersey_number: number | null;
  primary_position: string | null;
}

export interface PlayerAnalysisDataset {
  matches: AnalysisMatch[];
  participations: AnalysisParticipation[];
  events: AnalysisEvent[];
  players: AnalysisPlayer[];
}

// ---------- Filters ----------

export interface AnalysisFilters {
  season_id?: string;
  competition_type?: string;
  official_only?: boolean;
  venue_type?: "home" | "away";
  date_from?: string;
  date_to?: string;
  /** Explicit match whitelist. Empty / undefined means "all matches". */
  match_ids?: string[];
  /** Restrict spatial + event metrics to one half. */
  half?: "all" | "first_half" | "second_half";
}

// ---------- Metrics ----------

export type MetricSection =
  | "participation"
  | "passing"
  | "attacking"
  | "defensive"
  | "duels"
  | "security"
  | "other";

export const SECTION_LABEL: Record<MetricSection, string> = {
  participation: "Participation",
  passing: "Passing & Creation",
  attacking: "Attacking",
  defensive: "Defensive",
  duels: "Duels",
  security: "Ball Security",
  other: "Other",
};

/** How a metric's value should be read. */
export type MetricKind =
  | "count" // raw count, per 90 available
  | "percent" // 0–100 share, no per 90
  | "value"; // absolute value (minutes, balance), no per 90

export interface MetricContext {
  playerId: string;
  /** Events where this player is the primary actor, filtered + oriented. */
  events: AnalysisEvent[];
  /** Participation rows for this player under the active filters. */
  participations: AnalysisParticipation[];
  minutes: number;
}

export interface MetricDefinition {
  id: string;
  label: string;
  section: MetricSection;
  kind: MetricKind;
  unit?: string;
  /** Lower values are better (e.g. turnovers lost). Inverts radar scoring. */
  lowerIsBetter?: boolean;
  /**
   * Deterministic fallback ceiling used by the normalizer when the cohort is
   * too small to build a benchmark. Documented per metric, never AI-derived.
   */
  referenceMax?: number;
  description?: string;
  /** Returns null when the metric is undefined for this player (e.g. 0/0). */
  compute: (ctx: MetricContext) => number | null;
}

export interface MetricValue {
  id: string;
  label: string;
  section: MetricSection;
  kind: MetricKind;
  unit?: string;
  /** Raw computed value (count, percent or absolute). */
  raw: number | null;
  /** Per-90 value; null for percent/value metrics or when minutes = 0. */
  per90: number | null;
}

/** Everything computed for one player under one filter set. */
export interface PlayerAnalysis {
  playerId: string;
  name: string;
  position: string | null;
  jerseyNumber: number | null;
  templateId: string;
  matches: number;
  starts: number;
  minutes: number;
  minutesPerMatch: number | null;
  /** Metric id → value. */
  metrics: Record<string, MetricValue>;
  /** Player events kept after filtering (used by heatmaps). */
  events: AnalysisEvent[];
}
