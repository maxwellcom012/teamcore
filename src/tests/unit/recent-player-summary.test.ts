import { describe, it, expect } from "vitest";
import { recentPlayerSummary } from "@/lib/player-analysis/recent-summary";
import type { PlayerAnalysisDataset } from "@/lib/player-analysis/core/types";

const dataset: PlayerAnalysisDataset = {
  players: [{ id: "me", display_name: "Me", jersey_number: 9, primary_position: "ST" }, { id: "other", display_name: "Other", jersey_number: 10, primary_position: "ST" }],
  matches: ["old", "latest", "unused"].map((id, i) => ({ id, kickoff_at: `2026-10-${17 + i}T15:00:00Z`, opponent_name: id, season_id: null, competition_type: "league", competition_name: null, venue_type: "home", attack_direction: null })),
  participations: [{ match_id: "old", player_id: "me", is_starter: true, minutes_played: 90, position: "ST" }, { match_id: "latest", player_id: "me", is_starter: true, minutes_played: 65, position: "ST" }, { match_id: "unused", player_id: "me", is_starter: false, minutes_played: 0, position: null }],
  events: [
    { id: "personal", match_id: "latest", player_id: "me", related_player_id: null, event_type: "goal", outcome: "successful", side: "own", period: "first_half", minute: 5, x_start: 90, y_start: 50, x_end: null, y_end: null },
    { id: "teammate", match_id: "latest", player_id: "other", related_player_id: null, event_type: "goal", outcome: "successful", side: "own", period: "first_half", minute: 6, x_start: 90, y_start: 50, x_end: null, y_end: null },
    { id: "old-goal", match_id: "old", player_id: "me", related_player_id: null, event_type: "goal", outcome: "successful", side: "own", period: "first_half", minute: 6, x_start: 90, y_start: 50, x_end: null, y_end: null },
  ],
};
describe("personal dashboard recent statistics", () => {
  it("uses the latest played match, not a later unused-sub entry", () => {
    const s = recentPlayerSummary(dataset, "me");
    expect(s?.match.id).toBe("latest");
    expect(s?.player.minutes).toBe(65);
  });
  it("excludes teammate and older-match goals", () => {
    expect(recentPlayerSummary(dataset, "me")?.player.metrics.goals.raw).toBe(1);
  });
  it("does not substitute another player's statistics for a missing player", () => {
    expect(recentPlayerSummary(dataset, "missing")).toBeNull();
  });
});