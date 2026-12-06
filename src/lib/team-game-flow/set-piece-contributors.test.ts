import { describe, expect, it } from "vitest";
import { analyseSetPieceContributors, type FlowEvent } from "./analysis";

const ev = (o: Partial<FlowEvent>): FlowEvent => ({ id: Math.random().toString(), match_id: "m", event_type: "pass", outcome: "successful", side: "own", period: "1", ...o });

describe("analyseSetPieceContributors", () => {
  it("credits the taker, the header scorer and the second-ball winner after our corner", () => {
    const rows = analyseSetPieceContributors([
      ev({ event_type: "corner_won", player_id: "taker", minute: 10, second: 0, x_start: 100, y_start: 0, x_end: 94, y_end: 45 }),
      ev({ event_type: "second_ball", player_id: "mid", minute: 10, second: 3, outcome: "successful" }),
      ev({ event_type: "goal", player_id: "cb", minute: 10, second: 5, x_start: 92, y_start: 50, body_part: "head" }),
      ev({ event_type: "shot", player_id: "cb", minute: 30, second: 0, x_start: 80, y_start: 50 }),
    ]);
    const taker = rows.find((r) => r.playerId === "taker")!;
    expect([taker.corners, taker.intoBox, taker.shotsCreated, taker.goalsCreated]).toEqual([1, 1, 1, 1]);
    const cb = rows.find((r) => r.playerId === "cb")!;
    expect([cb.shots, cb.goals, cb.headers]).toEqual([1, 1, 1]);
    expect(rows.find((r) => r.playerId === "mid")!.secondBallsWon).toBe(1);
  });
});
