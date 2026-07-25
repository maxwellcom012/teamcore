// Player Comparison Engine — Phase 15C
//
// Pure alignment layer over the Player Statistics Engine. Given two
// PlayerStatisticSets, produces a ComparisonResult that zips values by
// statistic id. No calculation, no normalization, no ranking, no AI, no UI.
//
// Public API:
//   comparePlayers({ a: { playerId, stats }, b: { playerId, stats } })

export * from "./core";
