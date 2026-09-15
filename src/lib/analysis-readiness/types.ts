// Analysis Readiness — types.
//
// Readiness answers one question for a coach: "how far can I trust the analysis
// of this match / of this season?". Every number is counted from the stored
// events. Nothing is estimated and no historical row is changed.

import type { ConfidenceLevel } from "@/lib/metric-confidence";

export interface ReadinessEvent {
  id: string;
  match_id: string;
  event_type: string;
  outcome: string | null;
  side: string | null;
  player_id: string | null;
  related_player_id?: string | null;
  period: string | null;
  x_start: number | null;
  y_start: number | null;
  video_start_ms: number | null;
  body_part?: string | null;
  set_piece?: string | null;
}

export type ReadinessDimensionKey =
  | "tagging"
  | "coordinates"
  | "video"
  | "receivers"
  | "outcomes"
  | "body_part"
  | "set_piece";

export interface ReadinessDimension {
  key: ReadinessDimensionKey;
  label: string;
  /** What this completeness score gates in the analysis. */
  gates: string;
  /** Rows that require the field. */
  expected: number;
  /** Rows that carry it. */
  present: number;
  pct: number | null;
  confidence: ConfidenceLevel;
  /** Plain-language reason behind the confidence rating. */
  reason: string;
  /** Weight in the overall readiness score. */
  weight: number;
}

export interface ReadinessScore {
  /** Rows the score was computed from. */
  events: number;
  matches: number;
  dimensions: ReadinessDimension[];
  /** Weighted 0..100 readiness score across the dimensions that apply. */
  overallPct: number | null;
  confidence: ConfidenceLevel;
  /** Short list of the gaps that hold the score back, worst first. */
  gaps: string[];
  /** Analysis rule set the score was produced with. */
  analysisVersion: string;
}

export interface MatchReadiness extends ReadinessScore {
  matchId: string;
  label: string;
  kickoffAt: string | null;
}

export interface ReadinessOverview {
  team: ReadinessScore;
  matches: MatchReadiness[];
}
