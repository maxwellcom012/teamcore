import { describe, expect, it } from "vitest";
import type { PitchCalibration, Point } from "../core/contracts/telestration-engine";
import { createAnnotation, DEFAULT_STYLE } from "../editor/tools";
import {
  activeCalibration, addPin, asPinReading, baseView, DEFAULT_PITCH_SETUP, measuredBetween, measuredSummary, metresBetween, movePin, pitchView,
  PRESETS, readingState, removePin, snapToMarkings, startReading, toImage, toPitch, MAX_PINS,
} from "../editor/pitch-calibration";

/** A real-perspective camera the analyst's picture came from: pitch metres -> picture. */
const camera = (p: Point): Point => {
  const w = 0.004 * p.x + 0.012 * p.y + 1.2;
  return { x: (0.012 * p.x + 0.004 * p.y + 0.5) / w, y: (-0.001 * p.x + 0.02 * p.y + 0.3) / w };
};
const pinned = (reading: PitchCalibration, points: readonly Point[]) => points.reduce((r, p) => addPin(r, p, camera(p))!, reading);
const fresh = (region: "left" | "centre" | "right" | "behind" = "centre") => startReading("r", 40, { ...DEFAULT_PITCH_SETUP, region });
/** Markings visible around the halfway line only: no penalty area in the picture. */
const MIDFIELD: Point[] = [{ x: -34, y: 52.5 }, { x: 34, y: 52.5 }, { x: 0, y: 43.35 }, { x: 0, y: 61.65 }];

describe("pitch reading by dragging the outline", () => {
  it("starts every camera choice with the outline inside the picture", () => {
    for (const region of ["left", "centre", "right", "behind"] as const) {
      const view = pitchView(fresh(region))!;
      expect(view.approximate).toBe(true);
      const aim = region === "left" ? { x: 0, y: 11 } : region === "right" ? { x: 0, y: 94 } : region === "behind" ? { x: 0, y: 11 } : { x: 0, y: 52.5 };
      const seen = toImage(view, aim)!;
      expect(seen.x).toBeGreaterThan(0.1); expect(seen.x).toBeLessThan(0.9);
      expect(seen.y).toBeGreaterThan(0.1); expect(seen.y).toBeLessThan(0.9);
    }
    // From the main stand the left goal is on the left of the picture.
    const centre = pitchView(fresh("centre"))!;
    expect(toImage(centre, { x: 0, y: 40 })!.x).toBeLessThan(toImage(centre, { x: 0, y: 65 })!.x);
    expect(baseView("centre")).toHaveLength(9);
  });

  it("reads the pitch exactly from four points away from any penalty area", () => {
    const reading = pinned(fresh(), MIDFIELD);
    const view = pitchView(reading)!;
    expect(view.approximate).toBeUndefined();
    expect(readingState(reading)).toEqual({ pins: 4, exact: true, ready: true });
    for (const p of [{ x: 12, y: 30 }, { x: -20.16, y: 16.5 }, { x: 0, y: 11 }, { x: -34, y: 80 }]) {
      const seen = toImage(view, p)!;
      expect(seen.x).toBeCloseTo(camera(p).x, 6); expect(seen.y).toBeCloseTo(camera(p).y, 6);
    }
    expect(metresBetween(view, camera({ x: 0, y: 52.5 }), camera({ x: 9.15, y: 52.5 }))!).toBeCloseTo(9.15, 5);
    expect(measuredBetween(view, camera({ x: 0, y: 52.5 }), camera({ x: 9.15, y: 52.5 }))!).toBeCloseTo(9.15, 5);
  });

  it("gives the same reading whichever camera choice the outline started from", () => {
    const a = pitchView(pinned(fresh("left"), MIDFIELD))!, b = pitchView(pinned(fresh("behind"), MIDFIELD))!;
    const pa = toImage(a, { x: 5, y: 20 })!, pb = toImage(b, { x: 5, y: 20 })!;
    expect(pa.x).toBeCloseTo(pb.x, 8); expect(pa.y).toBeCloseTo(pb.y, 8);
  });

  it("moves, then turns and sizes the outline with one and two points, without metres", () => {
    const start = fresh();
    const base = pitchView(start)!;
    const spot = { x: 0, y: 52.5 }, drop = { x: 0.3, y: 0.62 };
    const one = addPin(start, spot, drop)!;
    const moved = pitchView(one)!;
    expect(toImage(moved, spot)!.x).toBeCloseTo(drop.x, 9); expect(toImage(moved, spot)!.y).toBeCloseTo(drop.y, 9);
    // A pure shift: every other point moves by the same amount.
    const other = { x: 20, y: 30 };
    expect(toImage(moved, other)!.x - toImage(base, other)!.x).toBeCloseTo(drop.x - toImage(base, spot)!.x, 9);
    expect(readingState(one)).toEqual({ pins: 1, exact: false, ready: false });

    const second = { x: 9.15, y: 52.5 }, drop2 = { x: 0.55, y: 0.6 };
    const two = addPin(one, second, drop2)!;
    const placed = pitchView(two)!;
    expect(toImage(placed, spot)!.x).toBeCloseTo(drop.x, 9); expect(toImage(placed, second)!.x).toBeCloseTo(drop2.x, 9);
    expect(toImage(placed, second)!.y).toBeCloseTo(drop2.y, 9);
    expect(placed.approximate).toBe(true);
    expect(readingState(two)).toEqual({ pins: 2, exact: false, ready: true });
    // Placed by eye: perspective for graphics, never a stated distance.
    expect(measuredBetween(placed, drop, drop2)).toBeNull();
    const line = createAnnotation("measurement", [drop, drop2], { style: DEFAULT_STYLE, frame: 40, count: 0, calibrationId: "r" })!;
    expect(measuredSummary(line, placed)).toBeNull();
    expect(measuredSummary(line, pitchView(pinned(fresh(), MIDFIELD))!)).toMatch(/^Length /);
  });

  it("keeps three points exactly where they were dropped and stays usable when points share one line", () => {
    const three = pinned(fresh(), MIDFIELD.slice(0, 3));
    const view = pitchView(three)!;
    for (const p of MIDFIELD.slice(0, 3)) { expect(toImage(view, p)!.x).toBeCloseTo(camera(p).x, 8); expect(toImage(view, p)!.y).toBeCloseTo(camera(p).y, 8); }
    // Four points on the halfway line cannot fix perspective: the outline is still placed, but only by eye.
    const line = pinned(fresh(), [{ x: -34, y: 52.5 }, { x: -9.15, y: 52.5 }, { x: 9.15, y: 52.5 }, { x: 34, y: 52.5 }]);
    const flat = pitchView(line)!;
    expect(flat.approximate).toBe(true);
    expect(readingState(line)).toEqual({ pins: 4, exact: false, ready: true });
    expect(toPitch(flat, { x: 0.5, y: 0.5 })).not.toBeNull();
  });

  it("grabs the marking under the pointer, preferring corners, and ignores open grass", () => {
    const reading = pinned(fresh(), MIDFIELD);
    const view = pitchView(reading)!;
    const near = camera({ x: 20.0, y: 16.8 });
    expect(snapToMarkings(view, reading, near, 0.03)).toEqual({ pitch: { x: 20.16, y: 16.5 } });
    const onLine = snapToMarkings(view, reading, camera({ x: 20.16, y: 8.1 }), 0.03)!;
    expect(onLine.line).toEqual({ axis: "x", value: 20.16 });
    expect(Math.abs(onLine.pitch.y - 8.1)).toBeLessThan(0.3);
    expect(snapToMarkings(view, reading, camera({ x: 11, y: 52.5 }), 0.03)!.line).toEqual({ axis: "y", value: 52.5 });
    const circle = snapToMarkings(view, reading, camera({ x: 6.47, y: 52.5 + 6.47 }), 0.03)!;
    expect(circle.line).toBeUndefined();
    expect(circle.circle).toEqual({ centre: { x: 0, y: 52.5 }, radius: 9.15 });
    // Where the circle meets the halfway line is a recognisable spot: an exact point, not a slide.
    expect(snapToMarkings(view, reading, camera({ x: 9.3, y: 52.4 }), 0.03)).toEqual({ pitch: { x: 9.15, y: 52.5 } });
    expect(snapToMarkings(view, reading, camera({ x: 3, y: 11 + 9.15 * Math.sqrt(1 - 9 / 9.15 ** 2) }), 0.03)!.circle).toEqual({ centre: { x: 0, y: 11 }, radius: 9.15 });
    expect(Math.hypot(circle.pitch.x, circle.pitch.y - 52.5)).toBeCloseTo(9.15, 1);
    expect(snapToMarkings(view, reading, camera({ x: 27, y: 35 }), 0.01)).toBeNull();
  });

  it("lets a point slide along a straight line: it fixes that line, not a spot on it", () => {
    // Halfway line and far touchline pinned anywhere along them are not enough; three points of the centre circle complete the reading.
    // The same camera zoomed in on the centre circle, as a broadcast close-up would be.
    const mid = camera({ x: 0, y: 52.5 });
    const zoomed = (p: Point): Point => ({ x: 0.5 + (camera(p).x - mid.x) * 2.5, y: 0.5 + (camera(p).y - mid.y) * 2.5 });
    const slide = (reading: PitchCalibration, on: Point, line: { axis: "x" | "y"; value: number }, grabbedAt: Point) => addPin(reading, grabbedAt, zoomed(on), { line })!;
    let reading = fresh();
    reading = slide(reading, { x: -21, y: 52.5 }, { axis: "y", value: 52.5 }, { x: 3, y: 52.5 });
    reading = slide(reading, { x: 26, y: 52.5 }, { axis: "y", value: 52.5 }, { x: 12, y: 52.5 });
    reading = slide(reading, { x: 34, y: 31 }, { axis: "x", value: 34 }, { x: 34, y: 50 });
    reading = slide(reading, { x: 34, y: 77 }, { axis: "x", value: 34 }, { x: 34, y: 60 });
    expect(pitchView(reading)!.approximate).toBe(true);
    // Two lines through one corner and two points still leave one freedom; it must not be called exact.
    for (const p of [{ x: 6.47, y: 58.97 }, { x: -6.47, y: 46.03 }]) reading = addPin(reading, p, zoomed(p))!;
    expect(pitchView(reading)!.approximate).toBe(true);
    reading = addPin(reading, { x: 0, y: 43.35 }, zoomed({ x: 0, y: 43.35 }))!;
    const view = pitchView(reading)!;
    expect(view.approximate).toBeUndefined();
    const seen = toImage(view, { x: -15, y: 20 })!;
    expect(seen.x).toBeCloseTo(zoomed({ x: -15, y: 20 }).x, 6); expect(seen.y).toBeCloseTo(zoomed({ x: -15, y: 20 }).y, 6);
  });

  it("reads a midfield picture from the halfway line, a touchline and the centre circle, grabbed anywhere along them", () => {
    const mid = camera({ x: 0, y: 52.5 });
    const zoomed = (p: Point): Point => ({ x: 0.5 + (camera(p).x - mid.x) * 2.5, y: 0.5 + (camera(p).y - mid.y) * 2.5 });
    const ring = { centre: { x: 0, y: 52.5 }, radius: 9.15 };
    const onRing = (angle: number): Point => ({ x: Math.cos(angle) * 9.15, y: 52.5 + Math.sin(angle) * 9.15 });
    let reading = fresh("left");
    // Where each pin was grabbed on the outline differs from where it is dropped: only the marking is the same.
    reading = addPin(reading, { x: 5, y: 52.5 }, zoomed({ x: -20, y: 52.5 }), { line: { axis: "y", value: 52.5 } })!;
    reading = addPin(reading, { x: -8, y: 52.5 }, zoomed({ x: 24, y: 52.5 }), { line: { axis: "y", value: 52.5 } })!;
    reading = addPin(reading, { x: -34, y: 50 }, zoomed({ x: -34, y: 38 }), { line: { axis: "x", value: -34 } })!;
    reading = addPin(reading, { x: -34, y: 55 }, zoomed({ x: -34, y: 70 }), { line: { axis: "x", value: -34 } })!;
    for (const [grab, drop] of [[0.3, 1.1], [2.0, 2.6], [4.0, 3.7]] as const) reading = addPin(reading, onRing(grab), zoomed(onRing(drop)), { circle: ring })!;
    expect(pitchView(reading)!.approximate).toBe(true);
    reading = addPin(reading, onRing(5.5), zoomed(onRing(5.0)), { circle: ring })!;
    const view = pitchView(reading)!;
    expect(readingState(reading)).toEqual({ pins: 8, exact: true, ready: true });
    for (const p of [{ x: -15, y: 20 }, { x: 20.16, y: 88.5 }, { x: 0, y: 52.5 }]) {
      const seen = toImage(view, p)!;
      expect(seen.x).toBeCloseTo(zoomed(p).x, 4); expect(seen.y).toBeCloseTo(zoomed(p).y, 4);
    }
    expect(metresBetween(view, zoomed({ x: 0, y: 52.5 }), zoomed({ x: 9.15, y: 52.5 }))!).toBeCloseTo(9.15, 3);
    // A pin dropped well off its marking is a placement by eye, not a measurement.
    const off = movePin(reading, 7, { x: zoomed(onRing(5.0)).x + 0.12, y: zoomed(onRing(5.0)).y + 0.1 });
    expect(pitchView(off)!.approximate).toBe(true);
  });

  it("does not call hand-placed points on one line an exact reading", () => {
    const wobble = [0.004, -0.003, 0.002, -0.004];
    const line = [{ x: -34, y: 52.5 }, { x: -9.15, y: 52.5 }, { x: 9.15, y: 52.5 }, { x: 34, y: 52.5 }]
      .reduce((r, p, i) => addPin(r, p, { x: camera(p).x + wobble[i]!, y: camera(p).y - wobble[i]! })!, fresh());
    expect(pitchView(line)!.approximate).toBe(true);
    // The same hand wobble on well-spread points is still an exact reading.
    const spread = MIDFIELD.reduce((r, p, i) => addPin(r, p, { x: camera(p).x + wobble[i]! / 4, y: camera(p).y - wobble[i]! / 4 })!, fresh());
    expect(pitchView(spread)!.approximate).toBeUndefined();
  });

  it("moves and removes points without the outline jumping, and caps their number", () => {
    const reading = pinned(fresh(), [...MIDFIELD, { x: 9.15, y: 52.5 }]);
    const before = toImage(pitchView(reading)!, { x: 10, y: 40 })!;
    const fewer = removePin(reading, 4);
    expect(fewer.pins).toHaveLength(4);
    const after = toImage(pitchView(fewer)!, { x: 10, y: 40 })!;
    expect(after.x).toBeCloseTo(before.x, 6); expect(after.y).toBeCloseTo(before.y, 6);
    // Down to three: approximate, but still exactly where it was.
    const three = removePin(fewer, 3);
    const kept = toImage(pitchView(three)!, { x: 10, y: 40 })!;
    expect(pitchView(three)!.approximate).toBe(true);
    expect(kept.x).toBeCloseTo(before.x, 6); expect(kept.y).toBeCloseTo(before.y, 6);
    const shifted = movePin(reading, 0, { x: 0.2, y: 0.4 });
    expect(shifted.pins![0]!.image).toEqual({ x: 0.2, y: 0.4 });
    expect(shifted.pins![0]!.pitch).toEqual(reading.pins![0]!.pitch);
    expect(movePin(reading, 0, { x: Number.NaN, y: 0 })).toBe(reading);
    let full = fresh();
    for (let i = 0; i < MAX_PINS; i += 1) full = addPin(full, { x: i, y: 10 + i * 3 }, camera({ x: i, y: 10 + i * 3 }))!;
    expect(addPin(full, { x: 1, y: 1 }, { x: 0.5, y: 0.5 })).toBeNull();
  });

  it("opens an older four-corner reading as the same outline and leaves stored readings usable", () => {
    const ids = PRESETS[0]!.landmarks;
    const at: Record<string, Point> = { pa_goal_l: { x: -20.16, y: 0 }, pa_goal_r: { x: 20.16, y: 0 }, pa_corner_r: { x: 20.16, y: 16.5 }, pa_corner_l: { x: -20.16, y: 16.5 } };
    const old: PitchCalibration = { id: "old", frame: 10, landmarks: ids, corners: ids.map((id) => camera(at[id]!)), pitchLength: 105, pitchWidth: 68, wholeVideo: true };
    const opened = asPinReading(old)!;
    expect(opened.pins).toHaveLength(4);
    expect(opened.landmarks).toEqual([]);
    const a = toImage(pitchView(old)!, { x: 3, y: 30 })!, b = toImage(pitchView(opened)!, { x: 3, y: 30 })!;
    expect(b.x).toBeCloseTo(a.x, 7); expect(b.y).toBeCloseTo(a.y, 7);
    expect(pitchView(opened)!.approximate).toBeUndefined();
    // Both kinds are offered to drawings; damaged numbers are not.
    const saved = { ...pinned(fresh(), MIDFIELD), wholeVideo: true };
    expect(activeCalibration([old, saved], 5000, 50)!.id).toBe("r");
    expect(pitchView({ ...saved, pins: [{ pitch: { x: Number.NaN, y: 0 }, image: { x: 0, y: 0 } }], base: [1, 2] })).not.toBeNull();
    expect(pitchView({ ...saved, frame: Number.NaN })).toBeNull();
  });
});
