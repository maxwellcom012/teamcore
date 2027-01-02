import { describe, expect, it } from "vitest";
import type { PitchCalibration, Point } from "../core/contracts/telestration-engine";
import { createAnnotation, DEFAULT_STYLE } from "../editor/tools";
import {
  activeCalibration, addPin, asPinReading, baseView, dragPin, DEFAULT_PITCH_SETUP, measuredBetween, measuredSummary, metresBetween, movePin, outlineHandles, pitchView,
  PRESETS, readingState, removePin, settle, snapToMarkings, startReading, toImage, toPitch, MAX_PINS, type MarkingGrab,
} from "../editor/pitch-calibration";

/** The real camera the picture came from (a stand camera, not one of the starting outlines): pitch metres -> picture. */
const TRUTH = baseView("centre", 120, 80);
const distant = (p: Point): Point => {
  const w = TRUTH[6]! * p.x + TRUTH[7]! * p.y + TRUTH[8]!;
  return { x: (TRUTH[0]! * p.x + TRUTH[1]! * p.y + TRUTH[2]!) / w, y: (TRUTH[3]! * p.x + TRUTH[4]! * p.y + TRUTH[5]!) / w };
};
/** The same camera zoomed in on the middle of the pitch, as a broadcast picture usually is. */
const camera = (p: Point): Point => ({ x: 0.5 + (distant(p).x - 0.5) * 2.2, y: 0.5 + (distant(p).y - 0.5) * 2.2 });
const fresh = (region: "left" | "centre" | "right" | "behind" = "centre") => startReading("r", 40, { ...DEFAULT_PITCH_SETUP, region });
/** One drag as the analyst makes it: grab a marking of the outline, drop it on the picture, release. */
const drop = (reading: PitchCalibration, grabbed: Point, at: Point, on?: Pick<MarkingGrab, "line">) => {
  const from = toImage(pitchView(reading)!, grabbed) ?? at;
  let next = addPin(reading, grabbed, from, on)!;
  const index = next.pins!.length - 1;
  for (let step = 1; step <= 16; step += 1) next = dragPin(next, index, { x: from.x + ((at.x - from.x) * step) / 16, y: from.y + ((at.y - from.y) * step) / 16 });
  return next;
};
const pinned = (reading: PitchCalibration, points: readonly Point[]) => points.reduce((r, p) => drop(r, p, camera(p)), reading);
/** Recognisable spots around the halfway line only: no penalty area in the picture. */
const MIDFIELD: Point[] = [{ x: -34, y: 52.5 }, { x: 34, y: 52.5 }, { x: 0, y: 43.35 }, { x: 0, y: 61.65 }];
const CIRCLE: Point[] = [{ x: -9.15, y: 52.5 }, { x: 9.15, y: 52.5 }, { x: 0, y: 43.35 }, { x: 0, y: 61.65 }];
const HALFWAY = { line: { axis: "y" as const, value: 52.5 } }, TOUCHLINE = { line: { axis: "x" as const, value: -34 } };
const matches = (reading: PitchCalibration, digits: number) => {
  const view = pitchView(reading)!;
  for (const p of [{ x: -15, y: 20 }, { x: 20.16, y: 88.5 }, { x: 0, y: 52.5 }, { x: -34, y: 52.5 }]) {
    const seen = toImage(view, p)!;
    expect(seen.x).toBeCloseTo(camera(p).x, digits); expect(seen.y).toBeCloseTo(camera(p).y, digits);
  }
};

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
    expect(readingState(fresh())).toEqual({ pins: 0, exact: false, ready: false });
  });

  it("reads the pitch exactly from four recognisable spots away from any penalty area", () => {
    const reading = pinned(fresh(), MIDFIELD);
    expect(pitchView(reading)!.approximate).toBeUndefined();
    expect(readingState(reading)).toEqual({ pins: 4, exact: true, ready: true });
    matches(reading, 6);
    const view = pitchView(reading)!;
    expect(metresBetween(view, camera({ x: 0, y: 52.5 }), camera({ x: 9.15, y: 52.5 }))!).toBeCloseTo(9.15, 5);
    expect(measuredBetween(view, camera({ x: 0, y: 52.5 }), camera({ x: 9.15, y: 52.5 }))!).toBeCloseTo(9.15, 5);
  });

  it("gives the same reading whichever camera choice the outline started from", () => {
    const a = pitchView(pinned(fresh("left"), MIDFIELD))!, b = pitchView(pinned(fresh("behind"), MIDFIELD))!;
    const pa = toImage(a, { x: 5, y: 20 })!, pb = toImage(b, { x: 5, y: 20 })!;
    expect(pa.x).toBeCloseTo(pb.x, 7); expect(pa.y).toBeCloseTo(pb.y, 7);
  });

  it("places the outline by eye from one to three points, keeping each where it was dropped, without metres", () => {
    const spot = { x: 0, y: 52.5 }, at = { x: 0.3, y: 0.62 };
    const one = drop(fresh(), spot, at);
    expect(toImage(pitchView(one)!, spot)!.x).toBeCloseTo(at.x, 5); expect(toImage(pitchView(one)!, spot)!.y).toBeCloseTo(at.y, 5);
    expect(readingState(one)).toEqual({ pins: 1, exact: false, ready: false });

    const second = { x: 9.15, y: 52.5 }, at2 = { x: 0.34, y: 0.7 };
    const two = drop(one, second, at2);
    const placed = pitchView(two)!;
    expect(toImage(placed, spot)!.x).toBeCloseTo(at.x, 5); expect(toImage(placed, second)!.x).toBeCloseTo(at2.x, 5);
    expect(toImage(placed, second)!.y).toBeCloseTo(at2.y, 5);
    expect(placed.approximate).toBe(true);
    expect(readingState(two)).toEqual({ pins: 2, exact: false, ready: true });
    // Placed by eye: perspective for graphics, never a stated distance.
    expect(measuredBetween(placed, at, at2)).toBeNull();
    const line = createAnnotation("measurement", [at, at2], { style: DEFAULT_STYLE, frame: 40, count: 0, calibrationId: "r" })!;
    expect(measuredSummary(line, placed)).toBeNull();
    expect(measuredSummary(line, pitchView(pinned(fresh(), MIDFIELD))!)).toMatch(/^Length /);

    const three = pinned(fresh(), MIDFIELD.slice(0, 3));
    expect(pitchView(three)!.approximate).toBe(true);
    for (const p of MIDFIELD.slice(0, 3)) { expect(toImage(pitchView(three)!, p)!.x).toBeCloseTo(camera(p).x, 5); expect(toImage(pitchView(three)!, p)!.y).toBeCloseTo(camera(p).y, 5); }
  });

  it("does not call points that share one line an exact reading, however carefully they are placed", () => {
    const along = [{ x: -34, y: 52.5 }, { x: -9.15, y: 52.5 }, { x: 9.15, y: 52.5 }, { x: 34, y: 52.5 }];
    const flat = pinned(fresh(), along);
    expect(pitchView(flat)!.approximate).toBe(true);
    expect(readingState(flat)).toEqual({ pins: 4, exact: false, ready: true });
    expect(toPitch(pitchView(flat)!, { x: 0.5, y: 0.5 })).not.toBeNull();
    const wobble = [0.004, -0.003, 0.002, -0.004];
    const shaky = along.reduce((r, p, i) => drop(r, p, { x: camera(p).x + wobble[i]!, y: camera(p).y - wobble[i]! }), fresh());
    expect(pitchView(shaky)!.approximate).toBe(true);
    // Three handles on the halfway line and one beside it, placed by hand: still one line short of a reading.
    const three = [{ x: -34, y: 52.5 }, { x: -9.15, y: 52.5 }, { x: 9.15, y: 52.5 }, { x: 0, y: 61.65 }];
    const nearly = three.reduce((r, p, i) => drop(r, p, { x: camera(p).x + wobble[i]! / 2, y: camera(p).y - wobble[i]! / 2 }), fresh());
    expect(pitchView(nearly)!.approximate).toBe(true);
    // The same hand wobble on well-spread spots is still an exact reading.
    const spread = MIDFIELD.reduce((r, p, i) => drop(r, p, { x: camera(p).x + wobble[i]! / 4, y: camera(p).y - wobble[i]! / 4 }), fresh());
    expect(pitchView(spread)!.approximate).toBeUndefined();
  });

  it("grabs a square handle when one is near, otherwise the straight line under the pointer", () => {
    const reading = pinned(fresh(), MIDFIELD);
    const view = pitchView(reading)!;
    expect(snapToMarkings(view, reading, camera({ x: 20.1, y: 16.6 }), 0.03)).toEqual({ pitch: { x: 20.16, y: 16.5 } });
    const onLine = snapToMarkings(view, reading, camera({ x: 20.16, y: 8.1 }), 0.02)!;
    expect(onLine.line).toEqual({ axis: "x", value: 20.16 });
    expect(Math.abs(onLine.pitch.y - 8.1)).toBeLessThan(0.3);
    expect(snapToMarkings(view, reading, camera({ x: 21, y: 52.5 }), 0.02)!.line).toEqual({ axis: "y", value: 52.5 });
    // The centre circle is stretched by its four handles: left, right, top and bottom.
    const handles = outlineHandles(105, 68);
    for (const spot of CIRCLE) {
      expect(handles).toContainEqual(spot);
      expect(snapToMarkings(view, reading, camera({ x: spot.x + 0.2, y: spot.y - 0.2 }), 0.03)).toEqual({ pitch: spot });
    }
    // Between handles a curve is not grabbed, and neither is open grass.
    expect(snapToMarkings(view, reading, camera({ x: 6.47, y: 52.5 + 6.47 }), 0.004)).toBeNull();
    expect(snapToMarkings(view, reading, camera({ x: 27, y: 35 }), 0.01)).toBeNull();
    // Every corner of the boxes and the pitch has a handle, at both ends.
    for (const spot of [{ x: -34, y: 0 }, { x: 34, y: 105 }, { x: 20.16, y: 88.5 }, { x: -9.16, y: 5.5 }, { x: 0, y: 20.15 }, { x: 34, y: 52.5 }]) expect(handles).toContainEqual(spot);
  });

  it("reads a midfield picture from the circle handles and the touchline dragged anywhere along it", () => {
    // Top and bottom of the circle on the halfway line, the halfway corner and one end of the circle: three share a line.
    let reading = [{ x: -9.15, y: 52.5 }, { x: 9.15, y: 52.5 }, { x: -34, y: 52.5 }].reduce((r, p) => drop(r, p, camera(p)), fresh("centre"));
    expect(readingState(reading)).toEqual({ pins: 3, exact: false, ready: true });
    reading = drop(reading, { x: 0, y: 61.65 }, camera({ x: 0, y: 61.65 }));
    expect(readingState(reading)).toEqual({ pins: 4, exact: false, ready: true });
    // The touchline grabbed at one spot and dropped at another: only the line is the same.
    reading = drop(reading, { x: -34, y: 57 }, camera({ x: -34, y: 66 }), TOUCHLINE);
    expect(readingState(reading)).toEqual({ pins: 5, exact: true, ready: true });
    const view = pitchView(reading)!;
    for (const p of [{ x: -15, y: 40 }, { x: 20.16, y: 88.5 }, { x: 0, y: 52.5 }]) {
      expect(toImage(view, p)!.x).toBeCloseTo(camera(p).x, 5); expect(toImage(view, p)!.y).toBeCloseTo(camera(p).y, 5);
    }
    expect(metresBetween(view, camera({ x: 0, y: 52.5 }), camera({ x: 9.15, y: 52.5 }))!).toBeCloseTo(9.15, 4);
    // The sliding pin stays on its line after release, and releasing again changes nothing.
    expect(reading.pins![4]!.pitch.x).toBe(-34);
    expect(reading.pins![4]!.pitch.y).toBeCloseTo(66, 3);
    expect(toImage(pitchView(settle(reading))!, { x: 3, y: 30 })!.x).toBeCloseTo(toImage(view, { x: 3, y: 30 })!.x, 9);
  });

  it("reads from the four circle handles alone when the circle is large in the picture, and only by eye when it is small", () => {
    const near = CIRCLE.reduce((r, p) => drop(r, p, camera(p)), fresh("left"));
    expect(readingState(near)).toEqual({ pins: 4, exact: true, ready: true });
    expect(metresBetween(pitchView(near)!, camera(CIRCLE[2]!), camera(CIRCLE[3]!))!).toBeCloseTo(18.3, 4);
    const far = CIRCLE.reduce((r, p) => drop(r, p, distant(p)), fresh("left"));
    expect(readingState(far)).toEqual({ pins: 4, exact: false, ready: true });
    expect(measuredBetween(pitchView(far)!, distant(CIRCLE[2]!), distant(CIRCLE[3]!))).toBeNull();
  });

  it("moves and removes points without the outline jumping, and caps their number", () => {
    const reading = pinned(fresh(), [...MIDFIELD, { x: 9.15, y: 52.5 }]);
    const before = toImage(pitchView(reading)!, { x: 10, y: 40 })!;
    const fewer = removePin(reading, 4);
    expect(fewer.pins).toHaveLength(4);
    const after = toImage(pitchView(fewer)!, { x: 10, y: 40 })!;
    expect(after.x).toBeCloseTo(before.x, 6); expect(after.y).toBeCloseTo(before.y, 6);
    // Down to three: by eye again, but still where it was.
    const three = removePin(fewer, 3);
    const kept = toImage(pitchView(three)!, { x: 10, y: 40 })!;
    expect(pitchView(three)!.approximate).toBe(true);
    expect(kept.x).toBeCloseTo(before.x, 5); expect(kept.y).toBeCloseTo(before.y, 5);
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
    // An older reading may come from any flat view, not only a square-pixel camera.
    const skewed = (p: Point): Point => { const w = 0.004 * p.x + 0.012 * p.y + 1.2; return { x: (0.012 * p.x + 0.004 * p.y + 0.5) / w, y: (-0.001 * p.x + 0.02 * p.y + 0.3) / w }; };
    const old: PitchCalibration = { id: "old", frame: 10, landmarks: ids, corners: ids.map((id) => skewed(at[id]!)), pitchLength: 105, pitchWidth: 68, wholeVideo: true };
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
