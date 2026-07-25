// Player Statistics Engine — Phase 14A.2
//
// Pipeline: (Match Metadata + Participation + Events) → Statistic Engine
//   → per-player / per-squad statistic sets with raw + per-90 values.
//
// Pure domain library. No UI, no DB, no React. Calculators self-register via
// a plugin registry; the engine is oblivious to specific statistic ids.
//
// Public API:
//   createPlayerStatisticsEngine(dataset).getPlayerStatistics(playerId, filters)
//   createPlayerStatisticsEngine(dataset).getSquadStatistics(filters)

export * from "./core";
export {
  registerStatistic,
  getStatistic,
  hasStatistic,
  listStatistics,
  listStatisticsByCategory,
} from "./registry/statistic-registry";

// Importing this module ensures all built-in calculators are registered,
// even when consumers import via deep paths.
import "./calculators";
