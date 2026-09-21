import { describe, expect, it } from "vitest";
import { expandMask, featherMask } from "@/lib/telestration/mask-refinement";
import { trackingConfidence } from "@/lib/telestration/player-segmentation";
import { layerOf, type Shape } from "@/lib/telestration/shapes";
import { isGroundShape } from "@/lib/telestration/render";

describe("player instance-mask processing", () => {
  it("expands and shrinks a soft player mask without colour assumptions", () => {
    const mask = new Uint8ClampedArray(25);
    mask[12] = 255;
    const expanded = expandMask(mask, 5, 5, 1);
    expect(expanded.filter((value) => value > 0)).toHaveLength(9);
    const shrunk = expandMask(expanded, 5, 5, -1);
    expect(shrunk[12]).toBe(255);
    expect(shrunk[0]).toBe(0);
  });

  it("feathers instance edges while preserving a strong centre", () => {
    const mask = new Uint8ClampedArray(49);
    for (let y = 2; y <= 4; y++) for (let x = 2; x <= 4; x++) mask[y * 7 + x] = 255;
    const soft = featherMask(mask, 7, 7, 1);
    expect(soft[3 * 7 + 3]).toBe(255);
    expect(soft[1 * 7 + 3]).toBeGreaterThan(0);
    expect(soft[1 * 7 + 3]).toBeLessThan(255);
  });

  it("decays propagated tracking confidence and requests a refresh at the gap limit", () => {
    expect(trackingConfidence(0.9, 0)).toBeCloseTo(0.9);
    expect(trackingConfidence(0.9, 500, 1000)).toBeCloseTo(0.45);
    expect(trackingConfidence(0.9, 1000, 1000)).toBe(0);
  });
});

describe("render layers", () => {
  const zone: Shape = {
    id: "z",
    kind: "rect",
    points: [
      { x: 0.1, y: 0.1 },
      { x: 0.3, y: 0.3 },
    ],
    color: "#facc15",
    width: 4,
  };

  it("puts pitch shapes behind players and labels above them", () => {
    expect(layerOf(zone)).toBe("behind_players");
    expect(isGroundShape(zone)).toBe(true);
    expect(layerOf({ ...zone, kind: "text", label: "Press" })).toBe("screen_space");
    // Player rings sit on the grass at the feet, so bodies stay visible.
    expect(layerOf({ ...zone, kind: "marker", label: "9" })).toBe("behind_players");
    expect(layerOf({ ...zone, kind: "pen" })).toBe("above_players");
  });

  it("honours an explicit layer chosen by the analyst", () => {
    expect(layerOf({ ...zone, renderLayer: "above_players" })).toBe("above_players");
    expect(isGroundShape({ ...zone, renderLayer: "above_players" })).toBe(false);
  });
});
