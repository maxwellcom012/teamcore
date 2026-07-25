// Team Statistics Engine: takes an indexed dataset + filters and runs every
// registered calculator. Pure. No I/O, no globals.

import {
  buildTeamContext,
  indexDataset,
  type IndexedTeamDataset,
} from "./statistic-context";
import {
  getTeamStatistic,
  listTeamStatistics,
} from "../registry/statistic-registry";
import type {
  TeamStatisticCalculator,
  TeamStatisticContext,
  TeamStatisticFilters,
  TeamStatisticResult,
  TeamStatisticsDataset,
} from "./statistic-types";

/** Team statistics keyed by statistic id. */
export type TeamStatisticSet = Record<string, TeamStatisticResult>;

function perMatch(raw: number, totalMatches: number): number | null {
  if (!totalMatches || totalMatches <= 0) return null;
  return raw / totalMatches;
}

/** Runs one calculator against a team context. */
export function runTeamStatistic(
  calc: TeamStatisticCalculator,
  ctx: TeamStatisticContext,
): TeamStatisticResult {
  const raw = calc.compute(ctx);
  const supportsPerMatch = calc.perMatch !== false;
  return {
    id: calc.id,
    label: calc.label,
    category: calc.category,
    unit: calc.unit,
    raw,
    perMatch: supportsPerMatch ? perMatch(raw, ctx.totalMatches) : null,
  };
}

/** Runs a subset (or all registered) calculators against a context. */
export function runTeamStatistics(
  ctx: TeamStatisticContext,
  ids?: string[],
): TeamStatisticSet {
  const defs: TeamStatisticCalculator[] = ids
    ? ids.map(getTeamStatistic)
    : listTeamStatistics();
  const out: TeamStatisticSet = {};
  for (const d of defs) out[d.id] = runTeamStatistic(d, ctx);
  return out;
}

// ---------- Public API ----------

export interface TeamStatisticsEngine {
  /** All team statistics under the given filters. */
  getTeamStatistics(
    filters?: TeamStatisticFilters,
    statisticIds?: string[],
  ): TeamStatisticSet;

  /** Escape hatch — the raw indexed dataset for advanced callers. */
  index: IndexedTeamDataset;
}

/**
 * Bind a dataset once and expose the reusable public API. Multiple filter
 * queries reuse the same index.
 */
export function createTeamStatisticsEngine(
  dataset: TeamStatisticsDataset,
): TeamStatisticsEngine {
  const idx = indexDataset(dataset);
  return {
    index: idx,
    getTeamStatistics(filters = {}, statisticIds) {
      const ctx = buildTeamContext(filters, idx);
      return runTeamStatistics(ctx, statisticIds);
    },
  };
}

// Ensure built-in calculators self-register whenever this engine module is
// loaded — including deep imports that bypass the package barrel.
import "../calculators";
