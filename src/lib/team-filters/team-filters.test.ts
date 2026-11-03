import { describe, expect, it } from "vitest";

import { toSequenceScope, OFFICIAL_COMPETITION_TYPES } from "./index";

describe("toSequenceScope", () => {
  it("returns an empty scope for empty filters", () => {
    expect(toSequenceScope({})).toEqual({});
  });

  it("maps season, dates and a single match", () => {
    expect(
      toSequenceScope({
        season_id: "s1",
        date_from: "2026-01-01T00:00:00.000Z",
        date_to: "2026-02-01",
        match_ids: ["m1"],
      }),
    ).toEqual({
      seasonId: "s1",
      dateFrom: "2026-01-01",
      dateTo: "2026-02-01",
      matchId: "m1",
    });
  });

  it("keeps every hand-picked match when several are selected", () => {
    const s = toSequenceScope({ match_ids: ["m1", "m2"] });
    expect(s.matchId).toBeUndefined();
    expect(s.matchIds).toEqual(["m1", "m2"]);
  });

  it("expands the competition shorthands so sequences use the same match set", () => {
    expect(toSequenceScope({ official_only: true }).competitionTypes).toEqual([
      ...OFFICIAL_COMPETITION_TYPES,
    ]);
    expect(toSequenceScope({ league_only: true }).competitionTypes).toEqual(["league"]);
    expect(toSequenceScope({ cup_only: true }).competitionTypes).toEqual(["cup"]);
    expect(toSequenceScope({ friendly_only: true }).competitionTypes).toEqual(["friendly"]);
  });

  it("prefers an explicit competition list over the shorthands", () => {
    expect(
      toSequenceScope({ competition_type: "cup", league_only: true }).competitionTypes,
    ).toEqual(["cup"]);
  });

  it("maps venue from both the field and the shorthands", () => {
    expect(toSequenceScope({ venue_type: "away" }).venue).toBe("away");
    expect(toSequenceScope({ home_only: true }).venue).toBe("home");
    expect(toSequenceScope({ away_only: true }).venue).toBe("away");
  });

  it("carries the unplayed-match policy through", () => {
    expect(toSequenceScope({ include_unplayed: true }).includeUnplayed).toBe(true);
  });
});
