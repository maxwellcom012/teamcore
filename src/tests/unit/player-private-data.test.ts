import { describe, it, expect } from "vitest";
import { privateAnalysisDataset } from "@/lib/player-private-data";
import { playerTeamMatchSummary } from "@/lib/player-team-match";
import type { PlayerAnalysisDataset } from "@/lib/player-analysis";

describe("player response privacy", () => {
  it("returns own events only, no teammate directory/references or unauthorized matches", () => {
    const dataset = {
      matches: [{ id: "m1" }, { id: "m2" }],
      participations: [
        { player_id: "me", match_id: "m1" },
        { player_id: "other", match_id: "m1" },
      ],
      players: [{ id: "me" }, { id: "other" }],
      events: [
        { id: "e1", player_id: "me", related_player_id: "other", match_id: "m1" },
        { id: "e2", player_id: "other", related_player_id: "me", match_id: "m1" },
        { id: "e3", player_id: "me", match_id: "m2" },
      ],
    } as unknown as PlayerAnalysisDataset;
    const out = privateAnalysisDataset(dataset, "me", new Set(["m1"]));
    expect(out.events.map((e) => e.id)).toEqual(["e1"]);
    expect(out.events[0].related_player_id).toBeNull();
    expect(out.players.map((p) => p.id)).toEqual(["me"]);
    expect(out.matches.map((m) => m.id)).toEqual(["m1"]);
    expect(JSON.stringify(out)).not.toContain("other");
  });
  it("team totals/maps include teammates' actions without identifiers", () => {
    const out = playerTeamMatchSummary({
      matches: [
        {
          id: "m",
          kickoff_at: "2026-11-01",
          season_id: null,
          competition_type: "league",
          competition_name: null,
          venue_type: "home",
          duration_minutes: 90,
          score_own: 1,
          score_opponent: 0,
          status: "completed",
        },
      ],
      participations: [],
      events: [
        {
          id: "private-event",
          match_id: "m",
          player_id: "private-player",
          related_player_id: "private-teammate",
          event_type: "shot",
          outcome: "goal",
          side: "own",
          period: "first_half",
          minute: 10,
          second: 0,
          x_start: 85,
          y_start: 50,
        },
      ],
    });
    expect(out.shots).toHaveLength(1);
    expect(out.shots[0].result).toBe("goal");
    expect(out.statistics.goals_scored_from_shots.raw).toBe(1);
    expect(JSON.stringify(out)).not.toContain("private-");
  });
});
