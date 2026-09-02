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
});
