// Ratings calculator tests — the season average and form trend must be exact
// aggregates of the canonical per-match ratings, never a parallel formula.

import { describe, expect, it } from "vitest";
import {
  buildPlayerContext,
  createPlayerStatisticsEngine,
  indexDataset,
  type PlayerStatisticsDataset,
} from "@/lib/player-statistics";
import {
  averageMatchRating,
  perMatchRatings,
  ratingTrend,
} from "@/lib/player-statistics/calculators/ratings";
import { matchRating } from "@/lib/player-ratings";
import { countPlayerMetrics, eventsOfPlayer } from "@/lib/match-player-stats";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const PLAYER = "p1";

function dataset(): PlayerStatisticsDataset {
  return {
    matches: [
      { id: "m1", kickoff_at: "2026-01-01T10:00:00Z", season_id: null, competition_type: "league", competition_name: null, venue_type: "home", duration_minutes: 90 },
      { id: "m2", kickoff_at: "2026-01-08T10:00:00Z", season_id: null, competition_type: "league", competition_name: null, venue_type: "away", duration_minutes: 90 },
    ],
    participations: [
      { match_id: "m1", player_id: PLAYER, is_starter: true, minute_in: 0, minute_out: null, minutes_played: 90, position: "ST", is_captain: false },
      { match_id: "m2", player_id: PLAYER, is_starter: true, minute_in: 0, minute_out: null, minutes_played: 45, position: "ST", is_captain: false },
    ],
    events: [
      // m1: one goal by the player.
      { id: "e1", match_id: "m1", player_id: PLAYER, related_player_id: null, event_type: "goal", outcome: "successful", minute: 10, second: 0 },
      // m2: nothing decisive.
    ],
  };
}

function expectedMatchRating(
  ds: PlayerStatisticsDataset,
  matchId: string,
  minutes: number,
  position: string,
): number {
  const rows = ds.events.filter((e) => e.match_id === matchId);
  const own = eventsOfPlayer(rows as unknown as OverlayEvent[], PLAYER);
  return matchRating(countPlayerMetrics(own), minutes, position).rating;
}

describe("perMatchRatings", () => {
  it("rates each played match with the canonical matchRating()", () => {
    const ds = dataset();
    const ctx = buildPlayerContext(PLAYER, {}, indexDataset(ds));
    const entries = perMatchRatings(ctx);
    expect(entries.map((e) => e.matchId)).toEqual(["m1", "m2"]);
    expect(entries[0].rating).toBe(expectedMatchRating(ds, "m1", 90, "ST"));
    expect(entries[1].rating).toBe(expectedMatchRating(ds, "m2", 45, "ST"));
  });
});

describe("averageMatchRating", () => {
  it("is the minutes-weighted average of the per-match ratings", () => {
    const ds = dataset();
    const ctx = buildPlayerContext(PLAYER, {}, indexDataset(ds));
    const r1 = expectedMatchRating(ds, "m1", 90, "ST");
    const r2 = expectedMatchRating(ds, "m2", 45, "ST");
    const expected = Math.round(((r1 * 90 + r2 * 45) / 135) * 10) / 10;
    expect(averageMatchRating(ctx)).toBe(expected);
  });

  it("returns 0 when the player has no participations", () => {
    const ds = dataset();
    const ctx = buildPlayerContext("nobody", {}, indexDataset(ds));
    expect(averageMatchRating(ctx)).toBe(0);
  });
});

describe("ratingTrend", () => {
  it("returns the most recent matches ordered oldest → newest", () => {
    const ds = dataset();
    const ctx = buildPlayerContext(PLAYER, {}, indexDataset(ds));
    const trend = ratingTrend(ctx, 5);
    expect(trend.map((e) => e.matchId)).toEqual(["m1", "m2"]);
    expect(ratingTrend(ctx, 1).map((e) => e.matchId)).toEqual(["m2"]);
  });
});

describe("avg_match_rating statistic", () => {
  it("is registered and matches averageMatchRating with no per-90", () => {
    const engine = createPlayerStatisticsEngine(dataset());
    const stats = engine.getPlayerStatistics(PLAYER, {}, ["avg_match_rating"]);
    const r = stats["avg_match_rating"];
    expect(r).toBeDefined();
    expect(r.per90).toBeNull();
    const ctx = buildPlayerContext(PLAYER, {}, engine.index);
    expect(r.raw).toBe(averageMatchRating(ctx));
  });
});
