import type { AnalysisEvent, PlayerAnalysisDataset } from "@/lib/player-analysis";

/** Strip cross-player references at the response boundary, not in the view. */
export function privateAnalysisDataset(
  full: PlayerAnalysisDataset,
  playerId: string,
  authorizedMatchIds: ReadonlySet<string>,
): PlayerAnalysisDataset {
  return {
    matches: full.matches.filter((m) => authorizedMatchIds.has(m.id)),
    participations: full.participations.filter(
      (p) => p.player_id === playerId && authorizedMatchIds.has(p.match_id),
    ),
    events: full.events
      .filter((e) => e.player_id === playerId && authorizedMatchIds.has(e.match_id))
      .map((e) => ({ ...e, related_player_id: null, parent_event_id: null })),
    players: full.players.filter((p) => p.id === playerId),
  };
}

export function privateEvents(rows: unknown): AnalysisEvent[] {
  if (!Array.isArray(rows)) throw new Error("Invalid personal data response");
  return rows as AnalysisEvent[];
}
