import { createPlayerAnalysisEngine } from "./core/engine";
import type { PlayerAnalysisDataset } from "./core/types";

/** Latest match with personal minutes or tagged own-team actions. */
export function recentPlayerSummary(dataset: PlayerAnalysisDataset, playerId: string) {
  const played = new Set(dataset.participations
    .filter((p) => p.player_id === playerId && p.minutes_played > 0).map((p) => p.match_id));
  for (const e of dataset.events) {
    if (e.player_id === playerId && e.side === "own") played.add(e.match_id);
  }
  const match = dataset.matches.filter((m) => played.has(m.id))
    .sort((a, b) => b.kickoff_at.localeCompare(a.kickoff_at))[0];
  if (!match) return null;
  const player = createPlayerAnalysisEngine(dataset, { match_ids: [match.id] }).analyse(playerId);
  return player ? { match, player } : null;
}