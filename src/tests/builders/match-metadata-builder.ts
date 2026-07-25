// Builder for MatchMetadata. Pure. No side effects.

import type { MatchMetadata } from "@/lib/intelligence/core/intelligence-context";

export function buildMatchMetadata(overrides: Partial<MatchMetadata> = {}): MatchMetadata {
  return {
    matchId: "match_test",
    teamId: "team_home",
    opponentId: "team_away",
    competition: "Test League",
    season: "2025/26",
    ...overrides,
  };
}
