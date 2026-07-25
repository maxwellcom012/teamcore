// Phase 14G — Team Comparison Engine (types)
//
// Pure projection layer over TeamStatisticSets produced by the Team
// Statistics Engine. This module owns NO calculations. Every number
// originates from the Team Statistics Engine.

import type {
  TeamStatisticCategory,
  TeamStatisticResult,
} from "@/lib/team-statistics";
import type { TeamStatisticSet } from "@/lib/team-statistics";

/** One "team" in the comparison — identity + its already-computed stats. */
export interface TeamComparisonEntry {
  /** Stable key, e.g. `${clubSlug}:${seasonId}`. */
  teamId: string;
  /** Human label — e.g. "SHABANA FC · 2024/25". */
  label: string;
  clubName: string;
  seasonId: string | null;
  seasonName: string | null;
  /** Output of createTeamStatisticsEngine(...).getTeamStatistics(filters). */
  stats: TeamStatisticSet;
}

export interface TeamComparisonInput {
  teams: TeamComparisonEntry[];
}

export interface TeamComparisonCell {
  raw: number | null;
  perMatch: number | null;
  isLeaderRaw: boolean;
  isLeaderPerMatch: boolean;
  diffFromLeaderRaw: number | null;
  diffFromLeaderPerMatch: number | null;
}

export interface TeamComparisonRow {
  id: string;
  label: string;
  category: TeamStatisticCategory;
  unit?: string;
  lowerIsBetter: boolean;
  cells: TeamComparisonCell[];
  leaderIndexRaw: number | null;
  leaderIndexPerMatch: number | null;
}

export interface TeamComparisonResult {
  teams: Array<Pick<TeamComparisonEntry, "teamId" | "label">>;
  /** Statistic ids in discovery order across the union of team stat sets. */
  statisticIds: string[];
  /** Per-row projections keyed by statistic id. */
  rows: Record<string, TeamComparisonRow>;
}

// Re-export for internal ergonomics.
export type { TeamStatisticResult };
