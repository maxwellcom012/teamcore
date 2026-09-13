import { describe, expect, it } from "vitest";

import { shotTotals } from "@/lib/matches/outcome-classification";
import {
  canonicalEventId,
  duplicateShotRows,
  resolveShotAttempts,
} from "@/lib/matches/shot-resolution";
import {
  buildDataQualityReport,
  validateEvents,
  type ValidatableEvent,
} from "@/lib/matches/event-validation";

const ev = (p: Partial<ValidatableEvent> = {}): ValidatableEvent => ({
  id: "e1",
  match_id: "m1",
  player_id: "p1",
  side: "own",
  event_type: "shot",
  outcome: "on_target",
  minute: 10,
  second: 0,
  ...p,
});

describe("shot resolution", () => {
  it("counts a shot and its paired goal row as one attempt", () => {
    const rows = [
      ev({ id: "s1", outcome: "goal" }),
      ev({ id: "g1", event_type: "goal", outcome: "neutral", second: 4 }),
    ];
    const resolved = resolveShotAttempts(rows);
    expect(resolved).toHaveLength(1);
    expect(resolved[0]!.id).toBe("s1");
    expect(shotTotals(resolved).goals).toBe(1);
    expect(duplicateShotRows(rows).map((e) => e.id)).toEqual(["g1"]);
  });

  it("keeps a standalone goal that has no paired shot", () => {
    const rows = [ev({ id: "g1", event_type: "goal", outcome: "neutral" })];
    expect(resolveShotAttempts(rows)).toHaveLength(1);
    expect(shotTotals(resolveShotAttempts(rows)).attempts).toBe(1);
  });

  it("keeps a goal outside the pairing window or by another shooter", () => {
    const far = [
      ev({ id: "s1" }),
      ev({ id: "g1", event_type: "goal", outcome: "neutral", minute: 11, second: 30 }),
    ];
    expect(resolveShotAttempts(far)).toHaveLength(2);

    const other = [
      ev({ id: "s1" }),
      ev({ id: "g1", event_type: "goal", outcome: "neutral", player_id: "p2", second: 2 }),
    ];
    expect(resolveShotAttempts(other)).toHaveLength(2);
  });

  it("pairs a penalty with its goal, and falls back to team when no player is tagged", () => {
    const pen = [
      ev({ id: "s1", event_type: "penalty", outcome: "successful" }),
      ev({ id: "g1", event_type: "goal", outcome: "neutral", second: 3 }),
    ];
    expect(resolveShotAttempts(pen)).toHaveLength(1);

    const noPlayer = [
      ev({ id: "s1", player_id: null }),
      ev({ id: "g1", event_type: "goal", player_id: null, outcome: "neutral", second: 5 }),
    ];
    expect(resolveShotAttempts(noPlayer)).toHaveLength(1);
  });

  it("folds a child row onto its canonical action and ignores non-shots", () => {
    expect(canonicalEventId({ id: "c1", parent_event_id: "s1" })).toBe("s1");
    const rows = [ev({ id: "s1" }), ev({ id: "c1", parent_event_id: "s1" }), ev({ id: "x", event_type: "pass" })];
    expect(resolveShotAttempts(rows).map((e) => e.id)).toEqual(["s1"]);
  });
});

describe("event validation", () => {
  it("flags unknown results, missing location, player and period", () => {
    const issues = validateEvents([
      { ...ev({ id: "a", outcome: "mystery", period: "first_half" }) },
      { ...ev({ id: "b", event_type: "tackle", outcome: "successful", player_id: null, period: null, x_start: null, y_start: null }) },
    ]);
    const kinds = issues.map((i) => `${i.eventId}:${i.kind}`);
    expect(kinds).toContain("a:unknown_outcome");
    expect(kinds).toContain("b:missing_location");
    expect(kinds).toContain("b:missing_player");
    expect(kinds).toContain("b:missing_period");
  });

  it("reports duplicate shots and missing video timestamps without changing data", () => {
    const rows = [
      ev({ id: "s1", outcome: "goal", period: "first_half", x_start: 90, y_start: 50 }),
      ev({ id: "g1", event_type: "goal", outcome: "neutral", second: 2, period: "first_half", x_start: 90, y_start: 50 }),
    ];
    const report = buildDataQualityReport(rows);
    expect(report.totalEvents).toBe(2);
    expect(report.duplicateShots).toBe(1);
    expect(report.missingVideoTimestamp).toBe(2);
  });
});

describe("penalty and shot tagged at the same clock", () => {
  // Real historical shape: a goal row, a shot row and a converted penalty row
  // all tagged for the same player at 45:00. That is ONE goal, not two.
  it("folds the goal row onto the converted penalty, not onto a plain shot", () => {
    const rows = [
      ev({ id: "g1", event_type: "goal", outcome: "neutral", minute: 45 }),
      ev({ id: "s1", event_type: "shot", outcome: "successful", minute: 45 }),
      ev({ id: "p1", event_type: "penalty", outcome: "successful", minute: 45 }),
    ];
    const resolved = resolveShotAttempts(rows);
    expect(resolved.map((e) => e.id).sort()).toEqual(["p1", "s1"]);
    expect(shotTotals(resolved).goals).toBe(1);
  });

  it("still folds onto a shot when no scoring row is available", () => {
    const rows = [
      ev({ id: "g1", event_type: "goal", outcome: "neutral", minute: 45 }),
      ev({ id: "s1", event_type: "shot", outcome: "successful", minute: 45 }),
    ];
    const resolved = resolveShotAttempts(rows);
    expect(resolved).toHaveLength(1);
    expect(shotTotals(resolved).goals).toBe(1);
  });
});

describe("duplicate scorer rows", () => {
  it("does not add a goal for a converted penalty when a goal row already covers it", () => {
    const rows = [
      ev({ id: "s1", event_type: "shot", outcome: "goal" }),
      ev({ id: "g1", event_type: "goal", outcome: "neutral", second: 2 }),
      ev({ id: "p1", event_type: "penalty", outcome: "successful", player_id: "p9", second: 4 }),
    ];
    const totals = shotTotals(resolveShotAttempts(rows));
    expect(totals.goals).toBe(1);
    expect(totals.attempts).toBe(2);
    expect(totals.onTarget).toBe(2);
  });

  it("keeps a converted penalty as a goal when no goal row exists", () => {
    const rows = [ev({ id: "p1", event_type: "penalty", outcome: "successful" })];
    expect(shotTotals(resolveShotAttempts(rows)).goals).toBe(1);
  });
});
