// Goal integrity of the shared shot-resolution layer.
//
// Several matches were tagged before video timing existed and carry the same
// clock (0:00 / 45:00) on every event. These tests lock the two defects that
// made team goals and xG disagree with the stored scores.

import { describe, expect, it } from "vitest";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";
import { isGoalEvent, shotTotals } from "@/lib/matches/outcome-classification";

type Row = {
  id: string;
  match_id: string;
  player_id: string;
  side: string;
  event_type: string;
  outcome: string;
  minute: number;
  second: number;
};

const row = (p: Partial<Row> & { id: string; event_type: string }): Row => ({
  match_id: "m1",
  player_id: "p1",
  side: "own",
  outcome: "neutral",
  minute: 0,
  second: 0,
  ...p,
});

describe("shot resolution — degenerate clocks", () => {
  it("keeps every goal when a player scored twice in a half tagged at one clock", () => {
    const rows = [
      row({ id: "s1", event_type: "shot", outcome: "successful" }),
      row({ id: "s2", event_type: "shot", outcome: "successful" }),
      row({ id: "g1", event_type: "goal" }),
      row({ id: "g2", event_type: "goal" }),
    ];
    const resolved = resolveShotAttempts(rows);
    expect(resolved).toHaveLength(2);
    expect(resolved.filter(isGoalEvent)).toHaveLength(2);
  });

  it("keeps an unpaired goal row as its own attempt", () => {
    const rows = [
      row({ id: "s1", event_type: "shot", outcome: "successful" }),
      row({ id: "g1", event_type: "goal" }),
      row({ id: "g2", event_type: "goal" }),
    ];
    const resolved = resolveShotAttempts(rows);
    expect(resolved).toHaveLength(2);
    expect(resolved.filter(isGoalEvent)).toHaveLength(2);
  });

  it("still collapses one shot + its goal into a single scored attempt", () => {
    const rows = [
      row({ id: "s1", event_type: "shot", outcome: "successful", minute: 12, second: 3 }),
      row({ id: "g1", event_type: "goal", minute: 12, second: 5 }),
    ];
    const resolved = resolveShotAttempts(rows);
    expect(resolved).toHaveLength(1);
    expect(isGoalEvent(resolved[0]!)).toBe(true);
  });
});

describe("penalty outcomes", () => {
  it("counts a converted penalty as a goal and as on target", () => {
    const pen = row({ id: "pk", event_type: "penalty", outcome: "successful" });
    expect(isGoalEvent(pen)).toBe(true);
    const totals = shotTotals([pen]);
    expect(totals.goals).toBe(1);
    expect(totals.onTarget).toBe(1);
    expect(totals.known).toBe(1);
  });

  it("counts a missed penalty as an attempt only", () => {
    const pen = row({ id: "pk", event_type: "penalty", outcome: "unsuccessful" });
    expect(isGoalEvent(pen)).toBe(false);
    const totals = shotTotals([pen]);
    expect(totals.attempts).toBe(1);
    expect(totals.goals).toBe(0);
  });

  it("does not double-count a penalty tagged with its own goal row", () => {
    const rows = [
      row({ id: "pk", event_type: "penalty", outcome: "successful", minute: 30 }),
      row({ id: "g", event_type: "goal", minute: 30, second: 2 }),
    ];
    const resolved = resolveShotAttempts(rows);
    expect(resolved).toHaveLength(1);
    expect(shotTotals(resolved).goals).toBe(1);
  });
});
