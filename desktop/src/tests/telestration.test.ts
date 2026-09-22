import { describe, expect, it } from "vitest";
import { interpolate } from "../services/telestration/canvas-telestration";
import type { TelestrationShape } from "../core/contracts";

const base: TelestrationShape = {
  id: "s1",
  kind: "arrow",
  points: [
    { x: 0, y: 0 },
    { x: 0.5, y: 0.5 },
  ],
  color: "#ffd400",
  width: 4,
  opacity: 1,
  layer: "behind_players",
};

describe("tactical animation", () => {
  it("keeps the shape as authored when there are no keyframes", () => {
    expect(interpolate(base, 3).points).toEqual(base.points);
  });

  it("interpolates positions and opacity between keyframes", () => {
    const shape: TelestrationShape = {
      ...base,
      keyframes: [
        { timeSeconds: 10, points: base.points, opacity: 0 },
        {
          timeSeconds: 12,
          points: [
            { x: 0.2, y: 0.2 },
            { x: 0.7, y: 0.7 },
          ],
          opacity: 1,
        },
      ],
    };
    const mid = interpolate(shape, 11);
    expect(mid.opacity).toBeCloseTo(0.5);
    expect(mid.points[0]!.x).toBeCloseTo(0.1);
    expect(mid.points[1]!.y).toBeCloseTo(0.6);

    expect(interpolate(shape, 9).opacity).toBe(0);
    expect(interpolate(shape, 30).opacity).toBe(1);
  });
});
