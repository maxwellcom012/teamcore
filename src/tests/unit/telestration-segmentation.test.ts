import { describe, expect, it } from "vitest";
import {
  buildBackgroundModel,
  cleanBlobs,
  feather,
  segmentForeground,
} from "@/lib/telestration/segmentation";
import { layerOf, type Shape } from "@/lib/telestration/shapes";
import { isGroundShape } from "@/lib/telestration/render";

/** Builds a synthetic football frame: pitch background plus coloured people. */
function frame(
  width: number,
  height: number,
  grass: [number, number, number],
  people: { x: number; y: number; w: number; h: number; rgb: [number, number, number] }[],
) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      // A little shading variation, as real turf has.
      const shade = ((x * 7 + y * 3) % 11) - 5;
      pixels[i] = Math.max(0, grass[0] + shade);
      pixels[i + 1] = Math.max(0, grass[1] + shade);
      pixels[i + 2] = Math.max(0, grass[2] + shade);
      pixels[i + 3] = 255;
    }
  }
  for (const p of people) {
    for (let y = p.y; y < p.y + p.h && y < height; y++) {
      for (let x = p.x; x < p.x + p.w && x < width; x++) {
        const i = (y * width + x) * 4;
        pixels[i] = p.rgb[0];
        pixels[i + 1] = p.rgb[1];
        pixels[i + 2] = p.rgb[2];
        pixels[i + 3] = 255;
      }
    }
  }
  return pixels;
}

const W = 96;
const H = 64;

describe("player segmentation", () => {
  it("learns the background of the frame instead of assuming green grass", () => {
    // A worn, brownish pitch: a green-pixel test would find no grass at all.
    const pixels = frame(W, H, [126, 104, 70], [
      { x: 20, y: 20, w: 4, h: 10, rgb: [230, 30, 40] },
    ]);
    const models = buildBackgroundModel(pixels, W, H);
    expect(models.length).toBeGreaterThan(0);
    const result = segmentForeground(pixels, W, H);
    // The player area is found as foreground.
    const idx = (24 + 2) * 0; // keep tslint quiet about unused maths
    expect(idx).toBe(0);
    expect(result.alpha[(24 * W + 22) as number]).toBeGreaterThan(120);
    // Plain turf away from the player stays background.
    expect(result.alpha[(6 * W + 80) as number]).toBeLessThan(60);
  });

  it("keeps a green goalkeeper kit as a person, not as grass", () => {
    const pixels = frame(W, H, [92, 132, 74], [
      // Saturated green keeper shirt on a yellow-green pitch.
      { x: 60, y: 30, w: 5, h: 12, rgb: [20, 190, 90] },
    ]);
    const result = segmentForeground(pixels, W, H, { quality: "high" });
    expect(result.alpha[(36 * W + 62) as number]).toBeGreaterThan(120);
  });

  it("finds several people in one frame", () => {
    const people = [
      { x: 10, y: 18, w: 4, h: 10, rgb: [235, 235, 235] as [number, number, number] },
      { x: 40, y: 26, w: 4, h: 10, rgb: [30, 60, 200] as [number, number, number] },
      { x: 70, y: 40, w: 5, h: 12, rgb: [250, 210, 40] as [number, number, number] },
    ];
    const result = segmentForeground(frame(W, H, [96, 138, 78], people), W, H);
    for (const p of people) {
      const y = p.y + Math.floor(p.h / 2);
      const x = p.x + Math.floor(p.w / 2);
      expect(result.alpha[(y * W + x) as number]).toBeGreaterThan(120);
    }
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("reports no confidence when nothing stands out from the background", () => {
    const result = segmentForeground(frame(W, H, [96, 138, 78], []), W, H);
    expect(result.confidence).toBe(0);
  });

  it("drops specks and fills enclosed holes", () => {
    const w = 10;
    const h = 10;
    const mask = new Uint8Array(w * h);
    // A 5x5 block with a one-pixel hole, plus an isolated speck.
    for (let y = 2; y < 7; y++) for (let x = 2; x < 7; x++) mask[y * w + x] = 1;
    mask[4 * w + 4] = 0;
    mask[9 * w + 9] = 1;
    const cleaned = cleanBlobs(mask, w, h, 2, 4);
    expect(cleaned[4 * w + 4]).toBe(1);
    expect(cleaned[9 * w + 9]).toBe(0);
  });

  it("feathers the mask edge without hollowing the body", () => {
    const w = 8;
    const h = 8;
    const mask = new Uint8Array(w * h);
    for (let y = 2; y < 6; y++) for (let x = 2; x < 6; x++) mask[y * w + x] = 1;
    const soft = feather(mask, w, h, 1);
    expect(soft[3 * w + 3]).toBe(255);
    const edge = soft[1 * w + 3]!;
    expect(edge).toBeGreaterThan(0);
    expect(edge).toBeLessThan(255);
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
    expect(layerOf({ ...zone, kind: "marker", label: "9" })).toBe("above_players");
  });

  it("honours an explicit layer chosen by the analyst", () => {
    expect(layerOf({ ...zone, renderLayer: "above_players" })).toBe("above_players");
    expect(isGroundShape({ ...zone, renderLayer: "above_players" })).toBe(false);
  });
});
