import { describe, expect, it } from "vitest";
import { analyseTeamDefending, type DefendEvent } from "@/lib/team-defending/analysis";

const ev = (id: string, x: number, outcome: string, side = "own"): DefendEvent => ({
  id, match_id: "m1", event_type: "second_ball", outcome, side, player_id: null, x_start: x, y_start: 50,
});

describe("second balls", () => {
  it("counts tagged second balls by third and outcome, ignoring opponent rows", () => {
    const a = analyseTeamDefending(
      [ev("a", 10, "successful"), ev("b", 50, "unsuccessful"), ev("c", 80, "successful"), ev("d", 80, "successful", "opponent")],
      1,
    );
    expect(a.secondBalls.totals.attempts).toBe(3);
    expect(a.secondBalls.byThird.map((r) => [r.third, r.won, r.lost])).toEqual([
      ["defensive", 1, 0],
      ["middle", 0, 1],
      ["attacking", 1, 0],
    ]);
  });
});
