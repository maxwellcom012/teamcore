import { describe, expect, it } from "vitest";
import { buildBuildupBreakdown, channelOf, isProgressive, type BUEvent } from "./engine";

const ev = (o: Partial<BUEvent>): BUEvent => ({ id: Math.random().toString(), match_id: "m", period: "1", minute: 1, second: 0, event_type: "pass", outcome: "successful", side: "own", player_id: "p1", x_start: 20, y_start: 50, x_end: 30, y_end: 50, ...o });

describe("build-up engine", () => {
  it("progressive = tagged, or ≥25 forward ending in opponent half", () => {
    expect(isProgressive(ev({ x_start: 30, x_end: 55 }))).toBe(true);
    expect(isProgressive(ev({ x_start: 10, x_end: 34 }))).toBe(false);
    expect(isProgressive(ev({ x_start: 5, x_end: 45 }))).toBe(false);
    expect(isProgressive(ev({ event_type: "progressive_pass", x_end: 21 }))).toBe(true);
  });
  it("channels split pitch width in thirds", () => {
    expect(channelOf(10)).toBe("left"); expect(channelOf(50)).toBe("centre"); expect(channelOf(90)).toBe("right");
  });
  it("counts final-third entries by channel, ignores opponent events and failed passes", () => {
    const b = buildBuildupBreakdown([
      ev({ x_start: 60, x_end: 75, y_end: 10 }),
      ev({ x_start: 60, x_end: 75, y_end: 90, outcome: "unsuccessful" }),
      ev({ x_start: 60, x_end: 75, y_end: 50, side: "opponent" }),
      ev({ event_type: "dribble", x_start: 62, x_end: 70, y_end: 50 }),
    ], 1, []);
    expect(b.entries).toEqual({ left: 1, centre: 1, right: 0 });
    expect(b.kpis.passAccuracy).toBe(50);
  });
  it("goal kicks split short/long at 35% and losses use only first two thirds", () => {
    const b = buildBuildupBreakdown([ev({ event_type: "goal_kick", x_start: 5, x_end: 20 }), ev({ event_type: "goal_kick", x_start: 5, x_end: 60, outcome: "unsuccessful" })], 2,
      [{ id: "a", matchId: "m", x: 10, y: 50, playerId: "p1" }, { id: "b", matchId: "m", x: 50, y: 10, playerId: null }, { id: "c", matchId: "m", x: 80, y: 50, playerId: null }]);
    expect(b.goalKicks).toMatchObject({ short: 1, shortOk: 1, long: 1, longOk: 0 });
    expect(b.lossByThird).toEqual({ defensive: 1, middle: 1 });
    expect(b.kpis.buildupLossesPerMatch).toBe(1);
  });
});
