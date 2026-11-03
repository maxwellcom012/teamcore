import { describe, expect, it } from "vitest";
import { readGoalPlacement } from "@/lib/matches/goal-placement";

describe("goal placement", () => {
  it("reads a tagged cell exactly", () => {
    expect(readGoalPlacement({ goal_placement: "top_left" })).toBe("top_left");
    expect(readGoalPlacement({ goal_placement: "wide_right" })).toBe("wide_right");
  });
  it("never infers a placement from missing or unknown values", () => {
    expect(readGoalPlacement(null)).toBeNull();
    expect(readGoalPlacement({})).toBeNull();
    expect(readGoalPlacement({ goal_placement: "corner" })).toBeNull();
  });
});
