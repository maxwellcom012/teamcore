import { describe, expect, it } from "vitest";
import type { Annotation, AnnotationScene, PitchCalibration, Point } from "../core/contracts/telestration-engine";
import { removeCalibration, saveCalibration, emptyScene } from "../editor/document";
import { createAnnotation, DEFAULT_STYLE } from "../editor/tools";
import { ribbonOutline } from "../editor/geometry";
import {
  activeCalibration, fitError, DEFAULT_PITCH_SETUP, formatMetres, gridLines, groundCircle, groundRectangle, groundRibbon, landmarks,
  localSquash, measuredSummary, metresBetween, pitchView, pitchViews, PRESETS, setupProblem, toImage, toPitch, viewFor,
} from "../editor/pitch-calibration";

/** A broadcast-like camera: pitch metres -> picture, with real perspective. */
const camera = (p: Point): Point => {
  const w = 0.004 * p.x + 0.012 * p.y + 1.2;
  return { x: (0.012 * p.x + 0.004 * p.y + 0.5) / w, y: (-0.001 * p.x + 0.02 * p.y + 0.3) / w };
};
/** Where the camera sees each chosen mark; a line mark is clicked somewhere along the line, not at a known spot. */
const marked = (ids: readonly string[]) => ids.map((id, i) => {
  const mark = landmarks(105, 68).find((l) => l.id === id)!;
  if (!mark.line) return camera(mark.at);
  const t = 0.2 + 0.13 * i;
  return camera({ x: mark.line.from.x + (mark.line.to.x - mark.line.from.x) * t, y: mark.line.from.y + (mark.line.to.y - mark.line.from.y) * t });
});
const PENALTY = PRESETS[0]!.landmarks;
const penalty: PitchCalibration = { id: "c1", frame: 100, landmarks: PENALTY, corners: marked(PENALTY), pitchLength: 105, pitchWidth: 68, wholeVideo: false };

describe("pitch reading", () => {
  it("places the markings by the laws of the game", () => {
    const at = (id: string) => landmarks(105, 68).find((l) => l.id === id)!.at;
    expect(at("pa_corner_r")).toEqual({ x: 20.16, y: 16.5 });
    expect(at("ga_corner_l")).toEqual({ x: -9.16, y: 5.5 });
    expect(at("spot")).toEqual({ x: 0, y: 11 });
    expect(at("post_r").x - at("post_l").x).toBeCloseTo(7.32, 6);
    expect(at("halfway_r")).toEqual({ x: 34, y: 52.5 });
    expect(landmarks(100, 64).find((l) => l.id === "flag_l")!.at).toEqual({ x: -32, y: 0 });
    // Every quick choice is usable; three points on the goal line are not.
    for (const preset of PRESETS) expect(setupProblem({ ...DEFAULT_PITCH_SETUP, landmarks: preset.landmarks })).toBeNull();
    expect(setupProblem({ ...DEFAULT_PITCH_SETUP, landmarks: ["post_l", "post_r", "pa_goal_r", "pa_corner_r"] })).toMatch(/cannot fix the pitch/);
    expect(setupProblem({ ...DEFAULT_PITCH_SETUP, landmarks: ["post_l", "post_r", "pa_goal_r", "pa_corner_r", "line_pa_front"] })).toMatch(/cannot fix the pitch/);
    expect(setupProblem({ ...DEFAULT_PITCH_SETUP, landmarks: ["post_l", "post_r"] })).toMatch(/2 more marks/);
  });

  it("recovers the camera from four marked corners and measures real metres anywhere on the grass", () => {
    const view = pitchView(penalty)!;
    expect(view).not.toBeNull();
    // Points far outside the marked area, never clicked by the analyst.
    const a = camera({ x: -12, y: 30 }), b = camera({ x: 18, y: 70 });
    // Any other four visible markings give the same measurement.
    const mixed = ["pa_goal_r", "pa_corner_r", "ga_corner_l", "spot"];
    expect(metresBetween(pitchView({ ...penalty, landmarks: mixed, corners: marked(mixed) })!, a, b)!).toBeCloseTo(50, 4);
    // Worn pitch: only the goal, one box corner and a touchline are visible.
    const worn = PRESETS.find((preset) => preset.id === "goal_box_side")!.landmarks;
    const reading = { ...penalty, landmarks: worn, corners: marked(worn) };
    expect(metresBetween(pitchView(reading)!, a, b)!).toBeCloseTo(50, 3);
    expect(fitError(reading)!).toBeLessThan(1e-4);
    expect(metresBetween(view, a, b)!).toBeCloseTo(50, 4);
    const back = toPitch(view, camera({ x: 11, y: 5.5 }))!;
    expect(back.x).toBeCloseTo(11, 5);
    expect(back.y).toBeCloseTo(5.5, 5);
    expect(toImage(view, { x: 20, y: 8 })!.x).toBeCloseTo(camera({ x: 20, y: 8 }).x, 6);
    expect(formatMetres(18.44)).toBe("18.4 m");
  });

  it("refuses clicks that cannot be the chosen markings", () => {
    const [p1, p2, p3, p4] = penalty.corners as [Point, Point, Point, Point];
    expect(pitchView({ ...penalty, corners: [p1, p3, p2, p4] })).toBeNull();
    expect(pitchView({ ...penalty, corners: [p1, p1, p3, p4] })).toBeNull();
    expect(pitchView({ ...penalty, corners: [p1, p2, p3] })).toBeNull();
    expect(pitchView({ ...penalty, landmarks: ["pa_goal_l", "pa_goal_r", "nope", "pa_corner_l"] })).toBeNull();
    // With extra marks, a click several metres off its line disagrees with the others and is refused.
    const worn = PRESETS.find((preset) => preset.id === "goal_box_side")!.landmarks;
    const clicks = marked(worn);
    expect(pitchView({ ...penalty, landmarks: worn, corners: [camera({ x: -3.66, y: 6 }), ...clicks.slice(1)] })).toBeNull();
    // A mirrored reading (left and right swapped) is the same pitch.
    const mirror = ["pa_goal_r", "pa_goal_l", "pa_corner_l", "pa_corner_r"];
    expect(metresBetween(pitchView({ ...penalty, landmarks: mirror })!, p1, p4)!).toBeCloseTo(16.5, 5);
  });

  it("draws a ground ring as a true circle in metres: far rings are smaller and flatter", () => {
    const view = pitchView(penalty)!;
    const span = (centre: Point) => {
      const ring = groundCircle(view, camera(centre), 1.5)!;
      for (const p of ring) expect(metresBetween(view, camera(centre), p)!).toBeCloseTo(1.5, 4);
      return Math.max(...ring.map((p) => p.x)) - Math.min(...ring.map((p) => p.x));
    };
    expect(span({ x: 20, y: 60 })).toBeLessThan(span({ x: 20, y: 5 }));
    const squash = localSquash(view, camera({ x: 20, y: 10 }), 16 / 9)!;
    expect(squash).toBeGreaterThan(0.08);
    expect(squash).toBeLessThan(1);
  });

  it("keeps a ground arrow head the same size in metres however long the arrow is", () => {
    const view = pitchView(penalty)!;
    const headWidth = (to: Point) => {
      const outline = groundRibbon(view, [camera({ x: 5, y: 5 }), camera({ x: (5 + to.x) / 2, y: (5 + to.y) / 2 }), camera(to)], 1, 1, 3, 4)!;
      const metres = outline.map((p) => toPitch(view, p)!);
      // Widest part across the arrow's direction is the head base.
      const d = { x: to.x - 5, y: to.y - 5 }, n = Math.hypot(d.x, d.y);
      const across = metres.map((p) => ((p.x - 5) * -d.y + (p.y - 5) * d.x) / n);
      return Math.max(...across) - Math.min(...across);
    };
    expect(headWidth({ x: 15, y: 5 })).toBeCloseTo(4, 3);
    expect(headWidth({ x: 45, y: 40 })).toBeCloseTo(4, 3);
    const flat = (length: number) => ribbonOutline([{ x: 0, y: 0 }, { x: length / 2, y: 0 }, { x: length, y: 0 }], 4, 4, 20, 20);
    const height = (points: number[]) => Math.max(...points.filter((_, i) => i % 2)) - Math.min(...points.filter((_, i) => i % 2));
    expect(height(flat(600))).toBe(height(flat(100)));
  });

  it("lines ground rectangles up with the pitch and reports their size", () => {
    const view = pitchView(penalty)!;
    const rect = groundRectangle(view, camera({ x: -20.16, y: 0 }), camera({ x: 20.16, y: 16.5 }))!;
    expect(rect.along).toBeCloseTo(40.32, 4);
    expect(rect.across).toBeCloseTo(16.5, 4);
    rect.corners.forEach((corner, i) => expect(corner.x).toBeCloseTo(penalty.corners[i]!.x, 6));
    // The check overlay puts the painted penalty spot where the camera sees it.
    const lines = gridLines(view, penalty);
    expect(lines.length).toBeGreaterThan(5);
    const corner = camera({ x: 20.16, y: 16.5 });
    expect(lines.some((line) => line.some((p) => Math.hypot(p.x - corner.x, p.y - corner.y) < 1e-6))).toBe(true);
  });

  it("offers a moving-camera reading only around its own moment, a fixed-camera one everywhere", () => {
    expect(activeCalibration([penalty], 100, 30)?.id).toBe("c1");
    expect(activeCalibration([penalty], 160, 30)?.id).toBe("c1");
    expect(activeCalibration([penalty], 161, 30)).toBeNull();
    expect(activeCalibration([{ ...penalty, wholeVideo: true }], 90000, 30)?.id).toBe("c1");
    const later = { ...penalty, id: "c2", frame: 150 };
    expect(activeCalibration([penalty, later], 140, 30)?.id).toBe("c2");
    expect(activeCalibration([{ ...penalty, corners: [penalty.corners[0]!, penalty.corners[0]!, penalty.corners[2]!, penalty.corners[3]!] }], 100, 30)).toBeNull();
  });

  it("links drawings to the reading, measures them, and frees them when it is removed", () => {
    const ctx = { style: DEFAULT_STYLE, frame: 100, count: 0 };
    const link = createAnnotation("measurement", [camera({ x: 5, y: 0 }), camera({ x: 5, y: 16.5 })], { ...ctx, calibrationId: "c1" })!;
    const text = createAnnotation("text", [{ x: 0.5, y: 0.5 }], { ...ctx, calibrationId: "c1" })!;
    const old = createAnnotation("arrow", [{ x: 0.2, y: 0.4 }, { x: 0.5, y: 0.6 }], ctx)!;
    expect(link.calibrationId).toBe("c1");
    expect(old.calibrationId).toBeUndefined();
    let scene: AnnotationScene = { ...emptyScene("clip"), annotations: [link, text, old] as Annotation[] };
    scene = saveCalibration(penalty, [old.id])(scene);
    const views = pitchViews(scene.calibrations);
    expect(scene.annotations[2]!.calibrationId).toBe("c1");
    expect(measuredSummary(link, viewFor(link, views)!)).toBe("Length 16.5 m");
    // Screen-space objects never follow the pitch.
    expect(viewFor({ ...text, layer: "screen" }, views)).toBeNull();
    scene = removeCalibration("c1")(scene);
    expect(scene.calibrations).toHaveLength(0);
    expect(scene.annotations.every((a) => a.calibrationId === undefined)).toBe(true);
  });
});

describe("pitch reading persistence and boundaries", () => {
  it("refuses malformed legacy readings instead of crashing or inventing metres", () => {
    expect(pitchView({ id: "old", corners: [] } as unknown as PitchCalibration)).toBeNull();
    expect(pitchView({ ...penalty, corners: [{ x: NaN, y: 1 }, ...penalty.corners.slice(1)] })).toBeNull();
    expect(pitchViews({ old: penalty } as unknown as PitchCalibration[]).size).toBe(0);
  });

  it("restores per-source pitch readings and drawing links through the local scene store", async () => {
    const { loadScene, sceneFile } = await import("../editor/scene-persistence");
    const { createLogger } = await import("../core/logger");
    const logger = createLogger({ scope: "test", level: "error", sinks: [] });
    const a = createAnnotation("measurement", [camera({ x: 0, y: 0 }), camera({ x: 0, y: 16.5 })], { style: DEFAULT_STYLE, frame: 100, count: 0, calibrationId: penalty.id })!;
    const scene = { ...emptyScene("source-a"), calibrations: [penalty], annotations: [a] };
    const files = new Map([[sceneFile("source-a"), JSON.stringify(scene)]]);
    const kv = { read: async (key: string) => files.get(key) ?? null, write: async (key: string, value: string) => { files.set(key, value); } };
    const restored = await loadScene(kv, "source-a", logger);
    expect(restored.calibrations).toEqual([penalty]);
    const view = viewFor(restored.annotations[0]!, pitchViews(restored.calibrations))!;
    expect(measuredSummary(restored.annotations[0]!, view)).toBe("Length 16.5 m");
    // A different source starts with its own empty scene, never the previous video's camera.
    expect((await loadScene(kv, "source-b", logger)).calibrations).toBeUndefined();
  });
});
