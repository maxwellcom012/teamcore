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

  it("selects inside manual masks so they can always be deleted or refined", () => {
    const mask: Shape = {
      ...zone,
      id: "mask",
      kind: "player_mask",
      points: [
        { x: 0.7, y: 0.1 },
        { x: 0.9, y: 0.1 },
        { x: 0.9, y: 0.4 },
        { x: 0.7, y: 0.4 },
      ],
      maskOperation: "add",
      trackingId: "player_01",
    };
    expect(hitTest({ x: 0.8, y: 0.2 }, [mask])?.id).toBe("mask");
  });

  it("moves every point of a shape together", () => {
    const moved = moveShape(arrow, 0.1, -0.05);
    expect(moved.points[0]).toEqual({ x: 0.30000000000000004, y: 0.45 });
    expect(moved.points[1]!.x).toBeCloseTo(0.7);
    expect(arrow.points[0]).toEqual({ x: 0.2, y: 0.5 });
  });
});

// A camera looking at the pitch from behind the goal: the far edge is narrower
// than the near edge, which is what makes drawings need perspective.
const marked = [
  { x: 0.2, y: 0.9 },
  { x: 0.8, y: 0.9 },
  { x: 0.65, y: 0.55 },
  { x: 0.35, y: 0.55 },
] as unknown as CalibrationPoints;

describe("telestration pitch perspective", () => {
  it("maps the marked corners back to the ground rectangle", () => {
    const h = homographyFromPoints(marked)!;
    expect(h).not.toBeNull();
    const corners = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
    corners.forEach((ground, i) => {
      const image = projectToImage(h, ground);
      expect(image.x).toBeCloseTo(marked[i]!.x, 6);
      expect(image.y).toBeCloseTo(marked[i]!.y, 6);
    });
  });

  it("round-trips an image point through the ground plane", () => {
    const h = homographyFromPoints(marked)!;
    const ground = projectToGround(h, { x: 0.5, y: 0.7 })!;
    const back = projectToImage(h, ground);
    expect(back.x).toBeCloseTo(0.5, 6);
    expect(back.y).toBeCloseTo(0.7, 6);
  });

  it("refuses a degenerate calibration instead of drawing nonsense", () => {
    const flat = [
      { x: 0.2, y: 0.5 },
      { x: 0.4, y: 0.5 },
      { x: 0.6, y: 0.5 },
      { x: 0.8, y: 0.5 },
    ] as unknown as CalibrationPoints;
    expect(homographyFromPoints(flat)).toBeNull();
  });

  it("draws a spotlight ring that is wider near the camera than far from it", () => {
    const h = homographyFromPoints(marked)!;
    const near = groundCirclePath(h, { x: 0.5, y: 0.88 }, 0.055)!;
    const far = groundCirclePath(h, { x: 0.5, y: 0.57 }, 0.055)!;
    const spanX = (pts: { x: number }[]) =>
      Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
    expect(spanX(near)).toBeGreaterThan(spanX(far));
  });

  it("extends an offside line across the pitch through the marked point", () => {
    const h = homographyFromPoints(marked)!;
    const [a, b] = groundCrossLine(h, { x: 0.5, y: 0.7 })!;
    expect(a.x).toBeLessThan(0.5);
    expect(b.x).toBeGreaterThan(0.5);
  });

  it("turns a zone into a pitch-aligned quad", () => {
    const h = homographyFromPoints(marked)!;
    const quad = groundQuad(h, { x: 0.4, y: 0.85 }, { x: 0.6, y: 0.6 })!;
    expect(quad).toHaveLength(4);
    expect(quad.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
  });
});

describe("telestration layers", () => {
  it("keeps zones, rings and pitch arrows behind the players", () => {
    expect(isGroundShape(zone)).toBe(true);
    expect(isGroundShape(arrow)).toBe(true);
    expect(GROUND_KINDS).toContain("offside_line");
  });

  it("lifts a shape above the players when the analyst asks for it", () => {
    expect(isGroundShape({ ...arrow, renderLayer: "above_players" })).toBe(false);
  });
});

