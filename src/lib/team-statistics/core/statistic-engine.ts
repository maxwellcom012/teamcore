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
  TeamStatisticMatchRow,
  TeamStatisticResult,
  TeamStatisticsDataset,
} from "./statistic-types";

/** Team statistics keyed by statistic id. */
export type TeamStatisticSet = Record<string, TeamStatisticResult>;

function perMatch(raw: number | null, totalMatches: number): number | null {
  if (raw == null) return null;
  if (!totalMatches || totalMatches <= 0) return null;
  return raw / totalMatches;
}

function per90(raw: number | null, totalMinutes: number): number | null {
  if (raw == null) return null;
  if (!totalMinutes || totalMinutes <= 0) return null;
  return (raw / totalMinutes) * 90;
}

/** Runs one calculator against a team context. */
export function runTeamStatistic(
  calc: TeamStatisticCalculator,
  ctx: TeamStatisticContext,
): TeamStatisticResult {
  const raw = calc.compute(ctx);
  const supportsRates = calc.perMatch !== false;
  return {
    id: calc.id,
    label: calc.label,
    category: calc.category,
    unit: calc.unit,
    raw,
    perMatch: supportsRates ? perMatch(raw, ctx.totalMatches) : null,
    per90: supportsRates ? per90(raw, ctx.totalMinutes) : null,
    sample: { matches: ctx.totalMatches },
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

/** One match's statistics, for trends and match-vs-match comparison. */
export interface TeamMatchStatistics {
  matchId: string;
  kickoffAt: string;
  opponent: string | null;
  competition: string | null;
  venue: string;
  scoreOwn: number | null;
  scoreOpponent: number | null;
  result: "win" | "draw" | "loss" | null;
  stats: TeamStatisticSet;
}

export interface TeamStatisticsEngine {
  /** All team statistics under the given filters. */
  getTeamStatistics(
    filters?: TeamStatisticFilters,
    statisticIds?: string[],
  ): TeamStatisticSet;

  /** The matches the current filters aggregate over, newest first. */
  getMatches(filters?: TeamStatisticFilters): TeamStatisticMatchRow[];

  /**
   * The filtered, oriented context — matches plus their events with our team
   * always attacking towards +x. Spatial views (passing zones, matrices,
   * networks) consume this instead of re-filtering or re-orienting anything.
   */
  getContext(filters?: TeamStatisticFilters): TeamStatisticContext;

  /**
   * Per-match breakdown of the same calculators — the single source for
   * results trends and match comparison. Ordered oldest → newest.
   */
  getPerMatchStatistics(
    filters?: TeamStatisticFilters,
    statisticIds?: string[],
  ): TeamMatchStatistics[];

  /** Escape hatch — the raw indexed dataset for advanced callers. */
  index: IndexedTeamDataset;
}

function resultOf(m: TeamStatisticMatchRow): "win" | "draw" | "loss" | null {
  if (m.abandoned) return null;
  if (m.score_own == null || m.score_opponent == null) return null;
  if (m.score_own > m.score_opponent) return "win";
  if (m.score_own < m.score_opponent) return "loss";
  return "draw";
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
    getMatches(filters = {}) {
      return buildTeamContext(filters, idx).matches;
    },
    getContext(filters = {}) {
      return buildTeamContext(filters, idx);
    },
    getPerMatchStatistics(filters = {}, statisticIds) {
      const matches = buildTeamContext(filters, idx).matches;
      const ordered = [...matches].sort((a, b) =>
        a.kickoff_at.localeCompare(b.kickoff_at),
      );
      return ordered.map((m) => {
        const ctx = buildTeamContext({ ...filters, match_ids: [m.id] }, idx);
        return {
          matchId: m.id,
          kickoffAt: m.kickoff_at,
          opponent: m.opponent_name ?? null,
          competition: m.competition_name ?? null,
          venue: String(m.venue_type),
          scoreOwn: m.score_own,
          scoreOpponent: m.score_opponent,
          result: resultOf(m),
          stats: runTeamStatistics(ctx, statisticIds),
        };
      });
    },
  };
}

// Ensure built-in calculators self-register whenever this engine module is
// loaded — including deep imports that bypass the package barrel.
import "../calculators";
