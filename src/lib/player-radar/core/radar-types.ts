// Phase 15E — Radar Data Engine
//
// Type-only module. The radar layer is a pure projection of a
// PlayerComparisonResult into a flat dataset consumable by any renderer.
// It performs NO calculation, NO normalization, NO scaling, and NO AI.

import type { PlayerComparisonResult } from "@/lib/player-comparison";

export interface RadarDatum {
  /** Statistic id from the Player Statistics Engine. */
  id: string;
  /** Display label copied verbatim from the comparison row. */
  label: string;
  /** Raw value for Player A, or null when absent. */
  playerA: number | null;
  /** Raw value for Player B, or null when absent. */
  playerB: number | null;
}

export type RadarDataset = RadarDatum[];

export interface RadarEngineInput {
  comparison: PlayerComparisonResult;
  /**
   * Optional whitelist of statistic ids to include, preserving the given
   * order. When omitted, all comparison rows are emitted in comparison order.
   */
  statisticIds?: string[];
}
