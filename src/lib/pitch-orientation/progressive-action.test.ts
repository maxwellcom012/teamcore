import { describe, expect, it } from "vitest";
import { isProgressiveAction } from "./orientation";
import { isProgressiveCarry } from "@/lib/player-analysis/core/metrics";

describe("isProgressiveAction uses the canonical 25% rule (axes swapped)", () => {
  it("matches isProgressiveCarry for the same move", () => {
    const cases: [number, number, number, number][] = [[50, 60, 50, 72], [50, 5, 50, 30], [50, 50, 50, 55], [20, 80, 30, 85]];
    for (const [x1, y1, x2, y2] of cases) {
      expect(isProgressiveAction({ x: x1, y: y1 }, { x: x2, y: y2 })).toBe(isProgressiveCarry(y1, x1, y2, x2));
    }
  });
  it("counts a 12m run in the opponent half that the old 30/15/10 rule also allowed, and rejects own-35% runs", () => {
    expect(isProgressiveAction({ x: 50, y: 60 }, { x: 50, y: 72 })).toBe(true);
    expect(isProgressiveAction({ x: 50, y: 5 }, { x: 50, y: 30 })).toBe(false);
  });
});
