import { describe, expect, it } from "vitest";
import { ballInNet } from "@/lib/tactics-board/model";

describe("ballInNet", () => {
  it("detects the ball behind either pitch goal line between the posts", () => {
    expect(ballInNet({ x: -1, y: 34 }, [])).toBe(true);
    expect(ballInNet({ x: 106, y: 34 }, [])).toBe(true);
    expect(ballInNet({ x: 106, y: 40 }, [])).toBe(false);
    expect(ballInNet({ x: 50, y: 34 }, [])).toBe(false);
  });
  it("uses the 7.32 m mouth for the full-size goal item", () => {
    const g = [{ kind: "bigGoal" as const, at: { x: 50, y: 30 } }];
    expect(ballInNet({ x: 53, y: 29 }, g)).toBe(true);
    expect(ballInNet({ x: 53, y: 29 }, [{ kind: "goal" as const, at: { x: 50, y: 30 } }])).toBe(false);
    expect(ballInNet({ x: 50, y: 31 }, g)).toBe(false);
  });
});
