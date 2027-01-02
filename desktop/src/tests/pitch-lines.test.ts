import { describe, expect, it } from "vitest";
import type { PitchCalibration, Point } from "../core/contracts/telestration-engine";
import { paintAgreement, paintedLines, snapToPaint } from "../editor/pitch-lines";
import { baseView, DEFAULT_PITCH_SETUP, pitchMarkings, pitchView, startReading, toImage } from "../editor/pitch-calibration";

const W = 640, H = 360;
/** The camera the picture really came from: the left-goal view, turned and zoomed a little. */
const TRUE = baseView("left", 105, 68);
const seen = (p: Point): Point => {
  const w = TRUE[6]! * p.x + TRUE[7]! * p.y + TRUE[8]!;
  const x = (TRUE[0]! * p.x + TRUE[1]! * p.y + TRUE[2]!) / w, y = (TRUE[3]! * p.x + TRUE[4]! * p.y + TRUE[5]!) / w;
  return { x: 0.5 + (x - 0.5) * 1.06 + 0.012, y: 0.5 + (y - 0.5) * 1.06 - 0.01 };
};

/** Green grass with the pitch markings painted in white as that camera sees them. */
function picture(lines = true): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i += 1) { const shade = ((i * 7919) % 13) - 6; data.set([52 + shade, 118 + shade, 44 + shade, 255], i * 4); }
  if (!lines) return data;
  for (const run of pitchMarkings(105, 68)) for (let i = 0; i + 1 < run.length; i += 1) {
    const a = run[i]!, b = run[i + 1]!, steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.05);
    for (let s = 0; s <= steps; s += 1) {
      const p = seen({ x: a.x + ((b.x - a.x) * s) / steps, y: a.y + ((b.y - a.y) * s) / steps });
      const x = Math.round(p.x * W), y = Math.round(p.y * H);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]] as const) if (x + dx >= 0 && y + dy >= 0 && x + dx < W && y + dy < H) data.set([235, 238, 232, 255], ((y + dy) * W + x + dx) * 4);
    }
  }
  return data;
}

const rough = (): PitchCalibration => startReading("r", 0, { ...DEFAULT_PITCH_SETUP, region: "left" });

describe("matching the outline to the painted lines", () => {
  it("finds thin white paint on grass and nothing on plain grass", () => {
    const mask = paintedLines(picture(), W, H), empty = paintedLines(picture(false), W, H);
    expect(mask.data.reduce((sum, v) => sum + v, 0)).toBeGreaterThan(800);
    expect(empty.data.reduce((sum, v) => sum + v, 0)).toBe(0);
  });

  it("moves a roughly placed outline onto the paint, curves included, and reports how close it is", () => {
    const mask = paintedLines(picture(), W, H);
    const before = paintAgreement(rough(), mask)!;
    const result = snapToPaint(rough(), mask)!;
    expect(result).not.toBeNull();
    expect(result.gap).toBeLessThan(before.gap);
    expect(result.gap).toBeLessThanOrEqual(2.5);
    const view = pitchView(result.calibration)!;
    expect(view.approximate).toBeUndefined();
    // Spots that were never pinned, on the arc and the box, land where the camera really shows them.
    for (const spot of [{ x: 0, y: 20.15 }, { x: 7.3, y: 16.5 }, { x: -20.16, y: 16.5 }, { x: 9.16, y: 5.5 }]) {
      const at = toImage(view, spot)!, truth = seen(spot);
      expect(Math.hypot((at.x - truth.x) * W, (at.y - truth.y) * H)).toBeLessThan(2.5);
    }
    expect(result.calibration.pins!.length).toBeGreaterThanOrEqual(4);
  });

  it("changes nothing when there is no paint to match or the outline is nowhere near it", () => {
    expect(snapToPaint(rough(), paintedLines(picture(false), W, H))).toBeNull();
    const far = startReading("r", 0, { ...DEFAULT_PITCH_SETUP, region: "behind" });
    expect(snapToPaint(far, paintedLines(picture(), W, H))).toBeNull();
  });
});
