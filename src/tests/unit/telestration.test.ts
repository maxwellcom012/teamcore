import { describe, expect, it } from "vitest";
import { distanceToShape, hitTest, moveShape } from "@/lib/telestration/hit-test";
import {
  groundCirclePath,
  groundCrossLine,
  groundQuad,
  homographyFromPoints,
  projectToGround,
  projectToImage,
  type CalibrationPoints,
} from "@/lib/telestration/homography";
import { GROUND_KINDS, isGroundShape } from "@/lib/telestration/render";
import { isComplete, shapesSchema, type Shape } from "@/lib/telestration/shapes";

const arrow: Shape = {
  id: "a1",
  kind: "arrow",
  points: [
    { x: 0.2, y: 0.5 },
    { x: 0.6, y: 0.5 },
  ],
  color: "#facc15",
  width: 5,
};

const zone: Shape = {
  id: "z1",
  kind: "rect",
  points: [
    { x: 0.7, y: 0.1 },
    { x: 0.9, y: 0.4 },
  ],
  color: "#22c55e",
  width: 4,
  fill: 0.2,
};

describe("telestration shapes", () => {
  it("validates a saved drawing", () => {
    expect(shapesSchema.safeParse([arrow, zone]).success).toBe(true);
  });

  it("rejects colours and coordinates it cannot draw", () => {
    expect(shapesSchema.safeParse([{ ...arrow, color: "red" }]).success).toBe(false);
    expect(shapesSchema.safeParse([{ ...arrow, points: [{ x: 9, y: 0 }] }]).success).toBe(false);
  });

  it("knows when a tool has enough points", () => {
    expect(isComplete("arrow", 1)).toBe(false);
    expect(isComplete("arrow", 2)).toBe(true);
    expect(isComplete("spotlight", 1)).toBe(true);
    expect(isComplete("polygon", 1)).toBe(false);
    expect(isComplete("polygon", 3)).toBe(true);
  });
});

describe("telestration selection", () => {
  it("selects the shape under the pointer", () => {
    expect(hitTest({ x: 0.4, y: 0.5 }, [arrow, zone])?.id).toBe("a1");
    expect(hitTest({ x: 0.8, y: 0.25 }, [arrow, zone])?.id).toBe("z1");
    expect(hitTest({ x: 0.05, y: 0.95 }, [arrow, zone])).toBeNull();
  });

  it("treats a point inside a zone as a hit", () => {
    expect(distanceToShape({ x: 0.8, y: 0.2 }, zone)).toBe(0);
  });

  it("prefers the shape drawn last when two overlap", () => {
    const overlap: Shape = { ...arrow, id: "a2" };
    expect(hitTest({ x: 0.4, y: 0.5 }, [arrow, overlap])?.id).toBe("a2");
  });

  it("moves every point of a shape together", () => {
    const moved = moveShape(arrow, 0.1, -0.05);
    expect(moved.points[0]).toEqual({ x: 0.30000000000000004, y: 0.45 });
    expect(moved.points[1]!.x).toBeCloseTo(0.7);
    expect(arrow.points[0]).toEqual({ x: 0.2, y: 0.5 });
  });
});
