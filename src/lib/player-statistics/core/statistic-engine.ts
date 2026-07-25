// Engine: takes an indexed dataset + filters and runs registered calculators.
// Pure. No I/O, no globals.

import {
  buildPlayerContext,
  indexDataset,
  listDatasetPlayerIds,
  type IndexedDataset,
} from "./statistic-context";
import {
  getStatistic,
  listStatistics,
} from "../registry/statistic-registry";
import type {
  PlayerStatisticContext,
  PlayerStatisticsDataset,
  StatisticCalculator,
  StatisticFilters,
  StatisticResult,
} from "./statistic-types";

/** Per-player statistics keyed by statistic id. */
export type PlayerStatisticSet = Record<string, StatisticResult>;

/** Squad statistics keyed by playerId → statistic id → result. */
export type SquadStatisticSet = Record<string, PlayerStatisticSet>;

function per90(raw: number, minutes: number): number | null {
  if (!minutes || minutes <= 0) return null;
  return (raw * 90) / minutes;
}

/** Runs one calculator against one player context. */
export function runStatistic(
  calc: StatisticCalculator,
  ctx: PlayerStatisticContext,
): StatisticResult {
  const raw = calc.compute(ctx);
  const supportsPer90 = calc.per90 !== false;
  return {
    id: calc.id,
    label: calc.label,
    category: calc.category,
    unit: calc.unit,
    raw,
    per90: supportsPer90 ? per90(raw, ctx.totalMinutes) : null,
  };
}

/** Runs a subset (or all registered) calculators against a context. */
export function runStatistics(
  ctx: PlayerStatisticContext,
  ids?: string[],
): PlayerStatisticSet {
  const defs: StatisticCalculator[] = ids ? ids.map(getStatistic) : listStatistics();
  const out: PlayerStatisticSet = {};
  for (const d of defs) out[d.id] = runStatistic(d, ctx);
  return out;
}

// ---------- Public API ----------

export interface PlayerStatisticsEngine {
  /** Statistics for one player under the given filters. */
  getPlayerStatistics(
    playerId: string,
    filters?: StatisticFilters,
    statisticIds?: string[],
  ): PlayerStatisticSet;

  /** Statistics for every player represented in the dataset. */
  getSquadStatistics(
    filters?: StatisticFilters,
    statisticIds?: string[],
  ): SquadStatisticSet;

  /** Escape hatch — the raw indexed dataset for advanced callers. */
  index: IndexedDataset;
}

/**
 * Bind a dataset once and expose the reusable public API. Multiple filter
 * queries reuse the same index.
 */
export function createPlayerStatisticsEngine(
  dataset: PlayerStatisticsDataset,
): PlayerStatisticsEngine {
  const idx = indexDataset(dataset);
  const playerIds = listDatasetPlayerIds(dataset);

  return {
    index: idx,
    getPlayerStatistics(playerId, filters = {}, statisticIds) {
      const ctx = buildPlayerContext(playerId, filters, idx);
      return runStatistics(ctx, statisticIds);
    },
    getSquadStatistics(filters = {}, statisticIds) {
      const out: SquadStatisticSet = {};
      for (const pid of playerIds) {
        const ctx = buildPlayerContext(pid, filters, idx);
        out[pid] = runStatistics(ctx, statisticIds);
      }
      return out;
    },
  };
}

// Ensure built-in calculators self-register whenever this engine module is
// loaded — including deep imports that bypass the package barrel.
import "../calculators";
