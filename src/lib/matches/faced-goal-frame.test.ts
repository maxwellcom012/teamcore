import { describe, it, expect } from "vitest";
import { buildFacedGoalFrame } from "./goal-frame";
const ev = (o: Record<string, unknown>) => ({ id: String(Math.random()), outcome: "successful", minute: 10, second: 0, period: "first_half", player_id: null, related_player_id: null, possession_id: null, ...o }) as never;
describe("buildFacedGoalFrame", () => {
  it("counts placed saves as saved and conceded goals as goals", () => {
    const d = buildFacedGoalFrame([
      ev({ event_type: "save", side: "own", metadata: { goal_placement: "low_left" } }),
      ev({ event_type: "conceded_goal", side: "opponent", minute: 30, x_start: 10, y_start: 50, metadata: { goal_placement: "top_right" } }),
      ev({ event_type: "save", side: "own", minute: 40 }),
    ]);
    expect(d.shots.length).toBe(2);
    expect(d.goals).toBe(1);
    expect(d.onTarget).toBe(2);
    expect(d.shots.find((s) => s.outcome === "saved")?.xgKnown).toBe(false);
  });
  it("ignores our own shots", () => {
    const d = buildFacedGoalFrame([ev({ event_type: "shot", side: "own", metadata: { goal_placement: "mid_center" } })]);
    expect(d.shots.length).toBe(0);
  });
});
