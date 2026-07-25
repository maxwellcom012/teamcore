// Phase 15A — Canonical Player Profile surface.
//
// Consumers (Comparison, Radar, Team, Scouting) MUST import from this barrel
// rather than instantiating the Player Statistics Engine directly.

export { PlayerProfileStatisticsView } from "./player-profile-statistics-view";
export type { PlayerProfileStatisticsViewProps } from "./player-profile-statistics-view";
export { CareerSummarySection } from "./career-summary-section";
export { ParticipationSummarySection } from "./participation-summary-section";
export { MatchHistoryTable } from "./match-history-table";
export {
  buildMatchHistory,
  buildParticipationSummary,
  type MatchHistoryRow,
  type ParticipationSummary,
} from "./projections";
