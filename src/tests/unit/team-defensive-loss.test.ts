import { describe, expect, it } from "vitest";

import { analyseDefensivePossessionLoss } from "@/lib/team-defending";
import type { DefensiveTransitionRow } from "@/lib/team-transitions";

const row = (overrides: Partial<DefensiveTransitionRow> & { sequenceId: string }): DefensiveTransitionRow => ({
  matchId: "m1",
  lossReason: "turnover_lost",
  lossThird: "middle",
  lossChannel: "central",
  loss: { x: 50, y: 50 },
  lossPlayerId: "p1",
  lossAction: "turnover_lost",
  defensiveActions: 0,
  recovered: false,
  concededLinked: false,
  outcome: "not_tagged",
  ...overrides,
});

describe("defensive possession-loss analysis", () => {
  it("plots the exact sequence end and separates unsuccessful action types", () => {
    const analysis = analyseDefensivePossessionLoss([
      row({ sequenceId: "a", lossReason: "unsuccessful_action", lossAction: "pass", loss: { x: 18, y: 74 } }),
      row({ sequenceId: "b", lossReason: "unsuccessful_action", lossAction: "dribble" }),
    ]);
    expect(analysis.points[0]).toMatchObject({ x: 18, y: 74, reasonKey: "unsuccessful:pass" });
    expect(analysis.byReason).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: "unsuccessful:pass", count: 1 }),
      expect.objectContaining({ key: "unsuccessful:dribble", count: 1 }),
    ]));
  });

  it("keeps missing locations out of the map without removing the loss", () => {
    const analysis = analyseDefensivePossessionLoss([
      row({ sequenceId: "a", loss: null }),
      row({ sequenceId: "b", loss: { x: 25, y: 40 } }),
    ]);
    expect(analysis.total).toBe(2);
    expect(analysis.located).toBe(1);
    expect(analysis.withoutLocation).toBe(1);
  });

  it("attributes player totals and defensive-third danger from sequence output", () => {
    const analysis = analyseDefensivePossessionLoss([
      row({ sequenceId: "a" }),
      row({ sequenceId: "b", lossPlayerId: "p1", lossThird: "defensive", recovered: true, outcome: "ball_recovered" }),
      row({ sequenceId: "c", lossPlayerId: "p2", lossThird: "attacking" }),
    ]);
    expect(analysis.players.find((player) => player.playerId === "p1")).toMatchObject({ losses: 2, defensiveThird: 1 });
    expect(analysis.defensiveThird).toBe(1);
    expect(analysis.trends[0]).toMatchObject({ losses: 3, recovered: 1 });
    expect(analysis.trends[0]?.recoveryRate).toBeCloseTo(100 / 3);
  });

  it("does not create a player row when the loss actor was not tagged", () => {
    const analysis = analyseDefensivePossessionLoss([row({ sequenceId: "a", lossPlayerId: null })]);
    expect(analysis.total).toBe(1);
    expect(analysis.players).toEqual([]);
  });
});
