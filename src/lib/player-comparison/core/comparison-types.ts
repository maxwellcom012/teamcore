// Phase 15C — Player Comparison Engine
//
// Type-only module. The comparison layer is a pure alignment pass over
// StatisticResults produced by the Player Statistics Engine. It performs
// no calculation, no normalization, no ranking, and no AI.

import type {
  PlayerStatisticSet,
  StatisticCategory,
  StatisticResult,
} from "@/lib/player-statistics";

// ---------- Inputs ----------

export interface ComparisonPlayerInput {
  playerId: string;
  stats: PlayerStatisticSet;
}

export interface PlayerComparisonInput {
  a: ComparisonPlayerInput;
  b: ComparisonPlayerInput;
}

// ---------- Output ----------

/**
 * A single statistic aligned across both players. When one side did not
 * produce a StatisticResult (e.g. calculator absent), that side is `null`;
 * the comparison layer never fabricates a value.
 */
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
  /** Statistic ids present in either side, in stable (sorted) order. */
  statisticIds: string[];
  /** Aligned rows keyed by statistic id. */
  rows: Record<string, ComparisonRow>;
}
