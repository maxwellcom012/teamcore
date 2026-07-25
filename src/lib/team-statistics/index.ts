// Team Statistics Engine — Phase 14A.3
//
// Pipeline: (Match Metadata + Participation + Events) → Team Statistic Engine
//   → team-level statistic set with raw + per-match values.
//
// Pure domain library. No UI, no DB, no React. Calculators self-register via
// a plugin registry; the engine is oblivious to specific statistic ids.
//
// Public API:
//   createTeamStatisticsEngine(dataset).getTeamStatistics(filters)

export * from "./core";
export {
  registerTeamStatistic,
  getTeamStatistic,
  hasTeamStatistic,
  listTeamStatistics,
  listTeamStatisticsByCategory,
} from "./registry/statistic-registry";

// Importing this module ensures all built-in calculators are registered,
// even when consumers import via deep paths.
import "./calculators";
