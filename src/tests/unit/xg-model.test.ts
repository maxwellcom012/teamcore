// Validation of the Team Core baseline location-based xG model.

import { describe, expect, it } from "vitest";
import {
  PENALTY_XG,
  calculateShotXG,
  dedupeShotEvents,
  shotsWithXG,
  summariseTeamXG,
  summariseXG,
  type XgEvent,
} from "@/lib/analytics/xg";

const shot = (p: Partial<XgEvent>): XgEvent => ({
  id: p.id ?? "e1",
  match_id: p.match_id ?? "m1",
  event_type: p.event_type ?? "shot",
  outcome: p.outcome ?? "on_target",
  x_start: p.x_start ?? 90,
  y_start: p.y_start ?? 50,
  player_id: p.player_id ?? "p1",
  side: p.side ?? "own",
  minute: p.minute ?? 10,
  second: p.second ?? 0,
  ...p,
});

describe("calculateShotXG", () => {
  it("never returns a negative or >1 value and is closer for central shots", () => {
    const close = calculateShotXG(shot({ x_start: 94, y_start: 50 }));
    const far = calculateShotXG(shot({ x_start: 65, y_start: 20 }));
    expect(close.xg!).toBeGreaterThan(far.xg!);
    for (const r of [close, far]) {
      expect(r.xg!).toBeGreaterThanOrEqual(0);
      expect(r.xg!).toBeLessThanOrEqual(1);
    }
  });

  it("uses the fixed penalty value instead of distance/angle logic", () => {
    const pen = calculateShotXG(shot({ event_type: "penalty", x_start: 20, y_start: 5 }));
    expect(pen.xg).toBe(PENALTY_XG);
    expect(pen.completeness).toBe("penalty");
  });

  it("records data completeness and only adjusts for tagged attributes", () => {
    const plain = calculateShotXG(shot({}));
    const header = calculateShotXG(shot({ body_part: "head" }));
    expect(plain.completeness).toBe("location_only");
    expect(header.completeness).toBe("location_and_body_part");
    expect(header.xg!).toBeLessThan(plain.xg!);
    expect(plain.adjustments).toHaveLength(0);
  });

  it("returns null without a location", () => {
    expect(calculateShotXG(shot({ x_start: null, y_start: null })).xg).toBeNull();
  });
});

describe("aggregation", () => {
  it("gives each shot at most one xG value and sums to the player total", () => {
    const events = [
      shot({ id: "a", x_start: 90 }),
      shot({ id: "b", x_start: 80, y_start: 40 }),
      shot({ id: "c", event_type: "goal", outcome: "goal", minute: 10, second: 3 }),
    ];
    const list = shotsWithXG(events);
    // "c" duplicates shot "a" (same player, within 10s) → folded away.
    expect(dedupeShotEvents(events)).toHaveLength(2);
    const summary = summariseXG(events, 90);
    const sum = list.reduce((a, s) => a + (s.xg.xg ?? 0), 0);
    expect(summary.totalXg).toBeCloseTo(Math.round(sum * 1000) / 1000, 3);
    expect(summary.shots).toBe(2);
  });

  it("computes per-90 from aggregate minutes and Goals − xG", () => {
    const s = summariseXG([shot({ id: "a", event_type: "penalty" })], 45);
    expect(s.xgPer90).toBeCloseTo((PENALTY_XG / 45) * 90, 3);
    expect(s.goalsMinusXg).toBeCloseTo(-PENALTY_XG, 3);
  });

  it("splits team xG For and Against from the same per-shot model", () => {
    const team = summariseTeamXG(
      [
        shot({ id: "a", side: "own" }),
        shot({ id: "b", side: "opponent", player_id: null }),
      ],
      { matches: 1 },
    );
    expect(team.xgFor).toBeGreaterThan(0);
    expect(team.xgAgainst).toBeGreaterThan(0);
    expect(team.xgPerMatch).toBeCloseTo(team.xgFor, 3);
  });

  it("separates penalty xG from open-play xG (npxG) without changing the total", () => {
    const s = summariseXG(
      [
        shot({ id: "p1", event_type: "penalty", player_id: "pa", minute: 5 }),
        shot({ id: "p2", event_type: "penalty", player_id: "pb", minute: 30 }),
        shot({ id: "o1", player_id: "pc", x_start: 88, y_start: 46, minute: 60 }),
      ],
      90,
    );
    expect(s.penaltyAttempts).toBe(2);
    expect(s.penaltyXg).toBeCloseTo(2 * PENALTY_XG, 3);
    expect(s.totalXg).toBeCloseTo(s.nonPenaltyXg + 2 * PENALTY_XG, 3);
    expect(s.nonPenaltyXg).toBeGreaterThan(0);
  });

  it("keeps a scored penalty as a goal while leaving npxG at zero", () => {
    const s = summariseXG(
      [shot({ id: "p1", event_type: "penalty", outcome: "goal", minute: 5 })],
      90,
    );
    expect(s.goals).toBe(1);
    expect(s.penaltyGoals).toBe(1);
    expect(s.nonPenaltyGoals).toBe(0);
    expect(s.totalXg).toBeCloseTo(PENALTY_XG, 3);
    expect(s.nonPenaltyXg).toBe(0);
    expect(s.nonPenaltyXgPer90).toBe(0);
  });

  it("counts a saved penalty as an attempt with xG but no goal", () => {
    const s = summariseXG(
      [shot({ id: "p1", event_type: "penalty", outcome: "saved", minute: 5 })],
      90,
    );
    expect(s.goals).toBe(0);
    expect(s.penaltyAttempts).toBe(1);
    expect(s.totalXg).toBeCloseTo(PENALTY_XG, 3);
  });

  it("exposes the team penalty split alongside xG For", () => {
    const team = summariseTeamXG(
      [
        shot({ id: "p1", side: "own", event_type: "penalty", minute: 5 }),
        shot({ id: "o1", side: "own", player_id: "pc", minute: 60 }),
      ],
      { matches: 1 },
    );
    expect(team.penaltyXgFor).toBeCloseTo(PENALTY_XG, 3);
    expect(team.xgFor).toBeCloseTo(team.penaltyXgFor + team.nonPenaltyXgFor, 3);
  });
});

