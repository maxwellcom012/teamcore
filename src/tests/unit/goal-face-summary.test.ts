import { describe, expect, it } from "vitest";
import { summarizeGoalFace } from "@/lib/matches/goal-face-summary";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

let seq = 0;
const shot = (over: Partial<OverlayEvent>): OverlayEvent => ({
  id: `e${++seq}`,
  event_type: "shot",
  outcome: "success",
  minute: 10,
  second: 0,
  player_id: "p1",
  related_player_id: null,
  possession_id: null,
  ...over,
});

describe("goal face summary", () => {
  it("counts shots, goals and xG in the tagged cell", () => {
    const s = summarizeGoalFace([
      shot({ minute: 10, metadata: { goal_placement: "top_left" }, x_start: 88, y_start: 45 }),
      shot({ minute: 25, metadata: { goal_placement: "top_left" }, x_start: 90, y_start: 50 }),
      shot({
        minute: 60,
        event_type: "goal",
        metadata: { goal_placement: "low_right" },
        x_start: 92,
        y_start: 50,
      }),
    ]);
    expect(s.total).toBe(3);
    expect(s.cells.top_left.shots).toBe(2);
    expect(s.cells.top_left.goals).toBe(0);
    expect(s.cells.low_right.shots).toBe(1);
    expect(s.cells.low_right.goals).toBe(1);
    expect(s.cells.low_right.xg).toBeGreaterThan(0);
    expect(s.untagged).toBe(0);
  });

  it("reports attempts without a placement as untagged, never inferred", () => {
    const s = summarizeGoalFace([
      shot({ x_start: 85, y_start: 50 }),
      shot({ metadata: { goal_placement: "over" } }),
    ]);
    expect(s.untagged).toBe(1);
    expect(s.cells.over.shots).toBe(1);
    expect(s.total).toBe(2);
  });

  it("ignores non-shot events", () => {
    const s = summarizeGoalFace([
      shot({ event_type: "pass", metadata: { goal_placement: "mid_center" } }),
    ]);
    expect(s.total).toBe(0);
    expect(s.cells.mid_center.shots).toBe(0);
  });
});
