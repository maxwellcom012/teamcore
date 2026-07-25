// Phase 15C — Player Comparison Engine
//
// Pure alignment layer. Given two PlayerStatisticSets already produced by
// createPlayerStatisticsEngine(...).getPlayerStatistics(playerId, filters),
// this module zips them by statistic id into a ComparisonResult.
//
// It intentionally performs NO math, NO ranking, NO normalization, and NO AI.
// If a statistic exists on one side but not the other, the missing side is
// reported as `null` — the engine never fabricates values.

import type {
  ComparisonRow,
  PlayerComparisonInput,
  PlayerComparisonResult,
} from "./comparison-types";

export function comparePlayers(input: PlayerComparisonInput): PlayerComparisonResult {
  const { a, b } = input;

  const ids = new Set<string>();
  for (const id of Object.keys(a.stats)) ids.add(id);
  for (const id of Object.keys(b.stats)) ids.add(id);
  const statisticIds = Array.from(ids).sort();

  const rows: Record<string, ComparisonRow> = {};
  for (const id of statisticIds) {
    const av = a.stats[id] ?? null;
    const bv = b.stats[id] ?? null;
    // Prefer descriptive metadata from whichever side produced a result.
    // No fallback string is invented; if both are null the id is skipped.
    const meta = av ?? bv;
    if (!meta) continue;
    rows[id] = {
      id,
      label: meta.label,
      category: meta.category,
      unit: meta.unit,
      a: av,
      b: bv,
    };
  }

  return {
    a: { playerId: a.playerId },
    b: { playerId: b.playerId },
    statisticIds: statisticIds.filter((id) => rows[id] !== undefined),
    rows,
  };
}
