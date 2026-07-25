// Phase 14C — Player Comparison Engine
//
// Type-only module. The comparison layer is a pure alignment pass over
// StatisticResults produced by the Player Statistics Engine. It performs
// no calculation of its own; it only zips, ranks (leader highlight), and
// computes signed differences from the leading value on each row.

import type {
  PlayerStatisticSet,
  StatisticCategory,
  StatisticResult,
} from "@/lib/player-statistics";

// ---------- Two-player (legacy) ----------

export interface ComparisonPlayerInput {
  playerId: string;
  stats: PlayerStatisticSet;
}

export interface PlayerComparisonInput {
  a: ComparisonPlayerInput;
  b: ComparisonPlayerInput;
}

export interface ComparisonRow {
  id: string;
  label: string;
  category: StatisticCategory;
  unit?: string;
  a: StatisticResult | null;
  b: StatisticResult | null;
}

export interface PlayerComparisonResult {
  a: { playerId: string };
  b: { playerId: string };
  statisticIds: string[];
  rows: Record<string, ComparisonRow>;
}

// ---------- Multi-player (2–4) ----------

export interface MultiComparisonPlayerInput {
  playerId: string;
  stats: PlayerStatisticSet;
}

export interface MultiComparisonInput {
  players: MultiComparisonPlayerInput[];
}

export interface MultiComparisonCell {
  raw: number | null;
  per90: number | null;
  isLeaderRaw: boolean;
  isLeaderPer90: boolean;
  /** Signed delta from the row's leading raw value. 0 for leader, negative otherwise. Null when missing. */
  diffFromLeaderRaw: number | null;
  diffFromLeaderPer90: number | null;
}

export interface MultiComparisonRow {
  id: string;
  label: string;
  category: StatisticCategory;
  unit?: string;
  /** true when a lower value is "better" for this statistic (e.g. discipline). */
  lowerIsBetter: boolean;
  cells: MultiComparisonCell[];
  /** Index into `cells` of the winner on raw, or null when tied / all missing. */
  leaderIndexRaw: number | null;
  leaderIndexPer90: number | null;
}

export interface MultiPlayerComparisonResult {
  players: { playerId: string }[];
  statisticIds: string[];
  rows: Record<string, MultiComparisonRow>;
}
