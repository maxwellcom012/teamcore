import { describe, expect, it } from "vitest";
import { buildGoalFrame, GOAL_FRAME_GEOMETRY as G } from "@/lib/matches/goal-frame";
import { summarizeGoalFace } from "@/lib/matches/goal-face-summary";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

let seq = 0;
const shot = (over: Partial<OverlayEvent>): OverlayEvent => ({
  id: `e${++seq}`, event_type: "shot", outcome: "success", minute: 10, second: 0,
  player_id: "p1", related_player_id: null, possession_id: null, ...over,
});

describe("goal frame", () => {
  const events = [
    shot({ minute: 5, metadata: { goal_placement: "top_left" }, x_start: 88, y_start: 45 }),
    shot({ minute: 30, event_type: "goal", metadata: { goal_placement: "low_right" }, x_start: 92, y_start: 50 }),
    shot({ minute: 40, metadata: { goal_placement: "over" }, x_start: 80, y_start: 50, outcome: "off_target" }),
    shot({ minute: 50, x_start: 85, y_start: 50 }),
  ];
  it("uses the same xG and counts as the goal-face summary", () => {
    const f = buildGoalFrame(events);
    const s = summarizeGoalFace(events);
    const sumXg = Object.values(s.cells).reduce((t, c) => t + c.xg, 0);
    expect(f.xg).toBeCloseTo(sumXg, 10);
    expect(f.shots.length).toBe(3);
    expect(f.untagged).toBe(1);
    expect(f.goals).toBe(1);
  });
  it("draws in-frame shots inside the goal mouth and 'over' above the bar", () => {
    const f = buildGoalFrame(events);
    const inFrame = f.shots.find((x) => x.placement === "low_right")!;
    expect(inFrame.cx).toBeGreaterThan(G.mouth.x);
    expect(inFrame.cx).toBeLessThan(G.mouth.x + G.mouth.w);
    expect(f.shots.find((x) => x.placement === "over")!.cy).toBeLessThan(G.mouth.y);
  });
});
