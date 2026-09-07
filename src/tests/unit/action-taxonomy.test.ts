import { describe, expect, it } from "vitest";
import {
  isBallLoss,
  isBallRecovery,
  isDefensiveAction,
  isPassEvent,
  passTotals,
  recoveryTotals,
  resolveRecoveries,
} from "@/lib/matches/action-taxonomy";
import { resolveShotAttempts, resolvedShotTotals } from "@/lib/matches/shot-resolution";

const e = (o: {
  id: string;
  event_type: string;
  outcome?: string | null;
  minute?: number;
  second?: number;
  player_id?: string | null;
}) => ({
  match_id: "m1",
  side: "own",
  player_id: "p1",
  minute: 10,
  second: 0,
  outcome: null,
  ...o,
});

describe("pass family and accuracy", () => {
  it("recognises every pass type once", () => {
    expect(isPassEvent({ event_type: "cross" })).toBe(true);
    expect(isPassEvent({ event_type: "tackle" })).toBe(false);
  });

  it("keeps untagged passes out of the accuracy denominator", () => {
    const t = passTotals([
      e({ id: "1", event_type: "pass", outcome: "successful" }),
      e({ id: "2", event_type: "pass", outcome: "unsuccessful" }),
      e({ id: "3", event_type: "pass", outcome: null }),
      e({ id: "4", event_type: "shot", outcome: "on_target" }),
    ]);
    expect(t.attempts).toBe(3);
    expect(t.decided).toBe(2);
    expect(t.undecided).toBe(1);
    expect(t.accuracy).toBe(50);
  });

  it("reports unknown accuracy rather than zero when nothing is decided", () => {
    expect(passTotals([e({ id: "1", event_type: "pass" })]).accuracy).toBeNull();
  });
});

describe("ball recovery and loss", () => {
  it("counts interceptions, tagged regains and won tackles only", () => {
    expect(isBallRecovery({ event_type: "interception" })).toBe(true);
    expect(isBallRecovery({ event_type: "turnover_won" })).toBe(true);
    expect(isBallRecovery({ event_type: "tackle", outcome: "successful" })).toBe(true);
    expect(isBallRecovery({ event_type: "tackle", outcome: "unsuccessful" })).toBe(false);
    expect(isBallRecovery({ event_type: "duel", outcome: "successful" })).toBe(false);
    expect(isBallLoss({ event_type: "turnover_lost" })).toBe(true);
    expect(isBallLoss({ event_type: "pass", outcome: "unsuccessful" })).toBe(false);
    expect(isDefensiveAction({ event_type: "clearance" })).toBe(true);
  });

  it("counts the same regain tagged twice only once", () => {
    const rows = [
      e({ id: "t1", event_type: "tackle", outcome: "successful", minute: 30, second: 2 }),
      e({ id: "w1", event_type: "turnover_won", minute: 30, second: 4 }),
      e({ id: "w2", event_type: "turnover_won", minute: 55, second: 0 }),
    ];
    expect(resolveRecoveries(rows)).toHaveLength(2);
    const totals = recoveryTotals(rows);
    expect(totals.recoveries).toBe(2);
    expect(totals.duplicateRows).toBe(1);
    expect(totals.tacklesWon).toBe(1);
  });
});

describe("shot resolution keeps the goal", () => {
  it("collapses a goal tagged next to its shot without losing the goal", () => {
    const rows = [
      e({ id: "s1", event_type: "shot", outcome: "on_target", minute: 20, second: 1 }),
      e({ id: "g1", event_type: "goal", outcome: "goal", minute: 20, second: 4 }),
      e({ id: "s2", event_type: "shot", outcome: "off_target", minute: 44 }),
    ];
    const resolved = resolveShotAttempts(rows);
    expect(resolved).toHaveLength(2);
    const totals = resolvedShotTotals(rows);
    expect(totals.attempts).toBe(2);
    expect(totals.goals).toBe(1);
    expect(totals.onTarget).toBe(1);
    expect(totals.accuracy).toBe(50);
  });

  it("leaves stored rows untouched", () => {
    const rows = [
      e({ id: "s1", event_type: "shot", outcome: "on_target", minute: 20, second: 1 }),
      e({ id: "g1", event_type: "goal", outcome: "goal", minute: 20, second: 4 }),
    ];
    const snapshot = JSON.stringify(rows);
    resolvedShotTotals(rows);
    expect(JSON.stringify(rows)).toBe(snapshot);
  });
});
