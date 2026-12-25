import type { Annotation, PitchCalibration, Point } from "../core/contracts/telestration-engine";
import { ribbonOutline } from "./geometry";

/**
 * Pitch reading. Four marked corners of a rectangle of known size give the
 * exact mapping between the grass (metres) and the picture, so ground graphics
 * are drawn in true perspective and distances are measured, never estimated.
 * Valid for the camera view the corners were marked on.
 */

type Matrix = readonly [number, number, number, number, number, number, number, number, number];

export interface PitchView {
  readonly id: string;
  readonly toImage: Matrix;
  readonly toPitch: Matrix;
}

/** A painted marking whose place on the pitch is known: an exact point, or any point along a line. */
export interface Landmark {
  readonly id: string;
  readonly label: string;
  /** Metres: x across the pitch from the middle of the goal line, y away from that goal line. For a line: its middle. */
  readonly at: Point;
  /** Set for a line: the click may be anywhere along it, so it fixes one coordinate only. */
  readonly line?: { readonly axis: "x" | "y"; readonly value: number; readonly from: Point; readonly to: Point };
}

export interface PitchSetup {
  /** Landmark ids in the order they will be clicked. */
  readonly landmarks: readonly string[];
  readonly pitchLength: number;
  readonly pitchWidth: number;
  readonly wholeVideo: boolean;
  readonly goalEdge?: "left" | "right" | "top" | "bottom";
}

export const MAX_MARKS = 8;

export const PRESETS: ReadonlyArray<{ id: string; name: string; landmarks: readonly string[] }> = [
  { id: "penalty_area", name: "Penalty area", landmarks: ["pa_goal_l", "pa_goal_r", "pa_corner_r", "pa_corner_l"] },
  { id: "goal_box_side", name: "Goal + box corner + touchline", landmarks: ["post_l", "post_r", "pa_goal_r", "pa_corner_r", "line_touch_r"] },
  { id: "goal_area", name: "Goal area", landmarks: ["ga_goal_l", "ga_goal_r", "ga_corner_r", "ga_corner_l"] },
  { id: "centre_circle", name: "Centre circle", landmarks: ["circle_l", "circle_near", "circle_r", "circle_far"] },
];

export const DEFAULT_PITCH_SETUP: PitchSetup = { landmarks: PRESETS[0]!.landmarks, pitchLength: 105, pitchWidth: 68, wholeVideo: false };

/** Seconds around its frame that a reading of a moving camera is offered for new drawings. */
export const MOMENT_SECONDS = 2;
/** A reading whose clicks disagree with the pitch by more than this many metres is refused. */
export const FIT_TOLERANCE = 1;

const size = (value: number, fallback: number) => (Number.isFinite(value) && value >= 40 && value <= 130 ? value : fallback);
const ARC = Math.sqrt(9.15 * 9.15 - 5.5 * 5.5);

/** Every markable point and line. Left and right are as seen facing the goal; a mirrored choice measures the same. */
export function landmarks(pitchLength = 105, pitchWidth = 68): Landmark[] {
  const half = size(pitchLength, 105) / 2, side = size(pitchWidth, 68) / 2;
  const pair = (id: string, label: string, x: number, y: number): Landmark[] => [
    { id: `${id}_l`, label: `${label}, left`, at: { x: -x, y } },
    { id: `${id}_r`, label: `${label}, right`, at: { x, y } },
  ];
  const across = (id: string, label: string, y: number, reach: number): Landmark => ({ id, label: `any point on ${label}`, at: { x: reach * 0.55, y }, line: { axis: "y", value: y, from: { x: -reach, y }, to: { x: reach, y } } });
  const along = (id: string, label: string, x: number, from: number, to: number): Landmark => ({ id, label: `any point on ${label}`, at: { x, y: from + (to - from) * 0.55 }, line: { axis: "x", value: x, from: { x, y: from }, to: { x, y: to } } });
  return [
    ...pair("flag", "corner flag", side, 0),
    ...pair("pa_goal", "penalty area meets the goal line", 20.16, 0),
    ...pair("pa_corner", "penalty-area corner", 20.16, 16.5),
    ...pair("ga_goal", "goal area meets the goal line", 9.16, 0),
    ...pair("ga_corner", "goal-area corner", 9.16, 5.5),
    ...pair("post", "foot of the goalpost", 3.66, 0),
    { id: "spot", label: "penalty spot", at: { x: 0, y: 11 } },
    ...pair("arc", "penalty arc meets the penalty area", ARC, 16.5),
    ...pair("halfway", "end of the halfway line", side, half),
    ...pair("circle", "centre circle meets the halfway line", 9.15, half),
    { id: "centre", label: "centre spot", at: { x: 0, y: half } },
    { id: "circle_near", label: "centre circle, point nearest this goal", at: { x: 0, y: half - 9.15 } },
    { id: "circle_far", label: "centre circle, point nearest the other goal", at: { x: 0, y: half + 9.15 } },
    across("line_goal", "the goal line", 0, side),
    across("line_ga_front", "the front line of the goal area", 5.5, 9.16),
    across("line_pa_front", "the front line of the penalty area", 16.5, 20.16),
    across("line_halfway", "the halfway line", half, side),
    along("line_pa_side_l", "the left side line of the penalty area", -20.16, 0, 16.5),
    along("line_pa_side_r", "the right side line of the penalty area", 20.16, 0, 16.5),
    along("line_touch_l", "the left touchline", -side, 0, half),
    along("line_touch_r", "the right touchline", side, 0, half),
  ];
}

const turn = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

function chosen(ids: readonly string[], pitchLength: number, pitchWidth: number): Landmark[] | null {
  if (ids.length < 4 || ids.length > MAX_MARKS || new Set(ids).size !== ids.length) return null;
  const all = landmarks(pitchLength, pitchWidth);
  const out: Landmark[] = [];
  for (const id of ids) {
    const found = all.find((l) => l.id === id);
    if (!found) return null;
    out.push(found);
  }
  return out;
}

/** Least squares for 8 unknowns from any number of equations [a1..a8, b]; null when they do not pin them down. */
function solve8(equations: number[][]): number[] | null {
  const n = 8;
  const rows = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => equations.reduce((sum, e) => sum + e[i]! * e[j]!, 0)));
  const scale = Math.max(...rows.map((row, i) => Math.abs(row[i]!)), 1e-30);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) if (Math.abs(rows[r]![col]!) > Math.abs(rows[pivot]![col]!)) pivot = r;
    if (Math.abs(rows[pivot]![col]!) < scale * 1e-11) return null;
    [rows[col], rows[pivot]] = [rows[pivot]!, rows[col]!];
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = rows[r]![col]! / rows[col]![col]!;
      for (let c = col; c <= n; c += 1) rows[r]![c]! -= factor * rows[col]![c]!;
    }
  }
  const out = rows.map((row, i) => row[n]! / row[i]!);
  return out.every(Number.isFinite) ? out : null;
}

/** Metres are divided by this while solving so the numbers stay well balanced. */
const UNIT = 50;

/** Picture -> pitch from the marks: a point gives both coordinates, a line mark gives one. */
function fit(marks: readonly Landmark[], image: readonly Point[]): Matrix | null {
  const equations: number[][] = [];
  marks.forEach((mark, i) => {
    const { x, y } = image[i]!;
    const X = mark.at.x / UNIT, Y = mark.at.y / UNIT;
    if (!mark.line || mark.line.axis === "x") equations.push([x, y, 1, 0, 0, 0, -(mark.line ? mark.line.value / UNIT : X) * x, -(mark.line ? mark.line.value / UNIT : X) * y, mark.line ? mark.line.value / UNIT : X]);
    if (!mark.line || mark.line.axis === "y") equations.push([0, 0, 0, x, y, 1, -(mark.line ? mark.line.value / UNIT : Y) * x, -(mark.line ? mark.line.value / UNIT : Y) * y, mark.line ? mark.line.value / UNIT : Y]);
  });
  if (equations.length < 8) return null;
  const g = solve8(equations);
  return g ? [g[0]! * UNIT, g[1]! * UNIT, g[2]! * UNIT, g[3]! * UNIT, g[4]! * UNIT, g[5]! * UNIT, g[6]!, g[7]!, 1] : null;
}

function invert(m: Matrix): Matrix | null {
  const [a, b, c, d, e, f, g, h, i] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  return [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det, (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det, (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det];
}

function apply(m: Matrix, p: Point): Point | null {
  const w = m[6] * p.x + m[7] * p.y + m[8];
  // Behind the camera or on the horizon: there is no such point.
  if (!(w > 1e-9)) return null;
  return { x: (m[0] * p.x + m[1] * p.y + m[2]) / w, y: (m[3] * p.x + m[4] * p.y + m[5]) / w };
}

/** A generic camera, used only to test whether a choice of marks can pin the pitch down. */
const PROBE: Matrix = [0.0113, 0.0041, 0.47, -0.0012, 0.0193, 0.31, 0.0037, 0.0118, 1.3];

/** Why a choice of marks cannot be used yet, in words; null when it can. */
export function setupProblem(setup: PitchSetup): string | null {
  const count = setup.landmarks.length;
  if (count < 4) return `Choose ${4 - count} more mark${count === 3 ? "" : "s"} on the pitch diagram.`;
  const marks = chosen(setup.landmarks, setup.pitchLength, setup.pitchWidth);
  if (!marks) return "Choose between four and eight different marks.";
  const image = marks.map((mark) => apply(PROBE, mark.at)!);
  const solved = fit(marks, image);
  const back = solved && apply(solved, apply(PROBE, { x: 13, y: 37 })!);
  if (!back || Math.hypot(back.x - 13, back.y - 37) > 1e-3) return "These marks cannot fix the pitch on their own. Add a mark away from the lines the others share.";
  return null;
}

/**
 * How far (metres) the marked clicks sit from where the reading puts those
 * markings; null when the clicks cannot be those markings on flat grass.
 */
export function fitError(calibration: PitchCalibration): number | null {
  const solved = solveReading(calibration);
  return solved ? solved.error : null;
}

function solveReading(calibration: PitchCalibration): { toPitch: Matrix; toImage: Matrix; error: number } | null {
  if (!calibration || typeof calibration.id !== "string" || !Array.isArray(calibration.landmarks) || !Array.isArray(calibration.corners)
    || !Number.isFinite(calibration.frame) || !Number.isFinite(calibration.pitchLength) || !Number.isFinite(calibration.pitchWidth)
    || calibration.corners.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null;
  const marks = chosen(calibration.landmarks, calibration.pitchLength, calibration.pitchWidth);
  if (!marks || calibration.corners.length !== marks.length) return null;
  const toPitch = fit(marks, calibration.corners);
  const toImage = toPitch && invert(toPitch);
  if (!toPitch || !toImage) return null;
  let error = 0;
  for (const [i, mark] of marks.entries()) {
    const seen = apply(toPitch, calibration.corners[i]!);
    if (!seen || !apply(toImage, seen)) return null;
    error = Math.max(error, mark.line ? Math.abs((mark.line.axis === "x" ? seen.x : seen.y) - mark.line.value) : Math.hypot(seen.x - mark.at.x, seen.y - mark.at.y));
  }
  if (!(error <= FIT_TOLERANCE)) return null;
  // Exact points must be arranged in the picture as on the pitch (or mirrored); a swapped click breaks that.
  const points = marks.map((mark, i) => ({ mark, image: calibration.corners[i]! })).filter((m) => !m.mark.line);
  let sign = 0;
  for (let i = 0; i < points.length; i += 1) for (let j = i + 1; j < points.length; j += 1) for (let k = j + 1; k < points.length; k += 1) {
    const onPitch = turn(points[i]!.mark.at, points[j]!.mark.at, points[k]!.mark.at);
    if (Math.abs(onPitch) < 0.5) continue;
    const seen = turn(points[i]!.image, points[j]!.image, points[k]!.image);
    if (Math.abs(seen) < 1e-7) return null;
    const match = Math.sign(seen) * Math.sign(onPitch);
    if (sign && match !== sign) return null;
    sign = match;
  }
  return { toPitch, toImage, error };
}

/** The usable view of a reading; null when its clicks cannot be those markings on flat grass. */
export function pitchView(calibration: PitchCalibration): PitchView | null {
  const solved = solveReading(calibration);
  return solved ? { id: calibration.id, toImage: solved.toImage, toPitch: solved.toPitch } : null;
}

export function pitchViews(calibrations: readonly PitchCalibration[] | undefined): Map<string, PitchView> {
  const views = new Map<string, PitchView>();
  for (const calibration of Array.isArray(calibrations) ? calibrations : []) {
    const view = pitchView(calibration);
    if (view) views.set(calibration.id, view);
  }
  return views;
}

/** The view a drawing follows; screen-space objects never follow the pitch. */
export function viewFor(annotation: Annotation, views: ReadonlyMap<string, PitchView>): PitchView | null {
  if (annotation.layer === "screen" || !annotation.calibrationId) return null;
  return views.get(annotation.calibrationId) ?? null;
}

/**
 * The reading offered at this frame: the nearest one marked within a couple of
 * seconds, else a fixed-camera reading. A moving camera gets none (fail closed).
 */
export function activeCalibration(calibrations: readonly PitchCalibration[] | undefined, frame: number, fps: number): PitchCalibration | null {
  const usable = (Array.isArray(calibrations) ? calibrations : []).filter((c) => pitchView(c));
  const window = Math.max(1, Math.round((fps > 0 ? fps : 30) * MOMENT_SECONDS));
  const near = usable.filter((c) => Math.abs(c.frame - frame) <= window).sort((a, b) => Math.abs(a.frame - frame) - Math.abs(b.frame - frame));
  if (near[0]) return near[0];
  const fixed = usable.filter((c) => c.wholeVideo);
  return fixed[fixed.length - 1] ?? null;
}

export const toPitch = (view: PitchView, image: Point) => apply(view.toPitch, image);
export const toImage = (view: PitchView, metres: Point) => apply(view.toImage, metres);

/** Metres on the grass between two picture points (at ground level). */
export function metresBetween(view: PitchView, a: Point, b: Point): number | null {
  const p = toPitch(view, a), q = toPitch(view, b);
  if (!p || !q) return null;
  const d = Math.hypot(q.x - p.x, q.y - p.y);
  return Number.isFinite(d) ? d : null;
}

export function formatMetres(metres: number): string {
  return `${metres >= 100 ? Math.round(metres) : metres.toFixed(1)} m`;
}

/** A circle on the grass around `centre` (picture point), as picture points; `scale` shrinks or grows it. */
export function groundCircle(view: PitchView, centre: Point, radius: number, steps = 48, from = 0, to = Math.PI * 2, scale = 1): Point[] | null {
  const c = toPitch(view, centre);
  if (!c || !(radius > 0)) return null;
  const out: Point[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = from + ((to - from) * i) / steps;
    const p = toImage(view, { x: c.x + Math.cos(angle) * radius * scale, y: c.y + Math.sin(angle) * radius * scale });
    if (!p) return null;
    out.push(p);
  }
  return out;
}

/** How flat a circle on the grass looks here: its height over its width in the picture (1 = seen from above). */
export function localSquash(view: PitchView, at: Point, aspect: number): number | null {
  const ring = groundCircle(view, at, 1, 24);
  if (!ring) return null;
  const xs = ring.map((p) => p.x), ys = ring.map((p) => p.y);
  const wide = (Math.max(...xs) - Math.min(...xs)) * aspect, tall = Math.max(...ys) - Math.min(...ys);
  if (!(wide > 0) || !(tall > 0)) return null;
  return Math.min(1, Math.max(0.08, tall / wide));
}

/** Metres covered by one full picture width at this point (sideways). */
export function metresPerWidth(view: PitchView, at: Point): number | null {
  const d = metresBetween(view, { x: at.x - 0.005, y: at.y }, { x: at.x + 0.005, y: at.y });
  return d && d > 0 ? d / 0.01 : null;
}

/**
 * A tapered arrow lying on the grass between picture points: built in metres
 * and projected, so the far end is truly smaller. Widths and head in metres.
 */
export function groundRibbon(view: PitchView, path: readonly Point[], tailWidth: number, frontWidth: number, headLength: number, headWidth: number): Point[] | null {
  const metres: Point[] = [];
  for (const p of path) {
    const g = toPitch(view, p);
    if (!g) return null;
    metres.push(g);
  }
  const flat = ribbonOutline(metres, tailWidth, frontWidth, headLength, headWidth);
  if (!flat.length) return null;
  const out: Point[] = [];
  for (let i = 0; i < flat.length; i += 2) {
    const p = toImage(view, { x: flat[i]!, y: flat[i + 1]! });
    if (!p) return null;
    out.push(p);
  }
  return out;
}

/** A rectangle lined up with the pitch lines, from two opposite picture corners. */
export function groundRectangle(view: PitchView, a: Point, b: Point): { corners: Point[]; along: number; across: number } | null {
  const p = toPitch(view, a), q = toPitch(view, b);
  if (!p || !q) return null;
  const corners: Point[] = [];
  for (const m of [p, { x: q.x, y: p.y }, q, { x: p.x, y: q.y }]) {
    const image = toImage(view, m);
    if (!image) return null;
    corners.push(image);
  }
  return { corners, along: Math.abs(q.x - p.x), across: Math.abs(q.y - p.y) };
}

/** An ellipse lined up with the pitch lines inside the same two corners. */
export function groundEllipse(view: PitchView, a: Point, b: Point, steps = 48): Point[] | null {
  const p = toPitch(view, a), q = toPitch(view, b);
  if (!p || !q) return null;
  const out: Point[] = [];
  for (let i = 0; i < steps; i += 1) {
    const angle = (Math.PI * 2 * i) / steps;
    const image = toImage(view, { x: (p.x + q.x) / 2 + (Math.cos(angle) * (q.x - p.x)) / 2, y: (p.y + q.y) / 2 + (Math.sin(angle) * (q.y - p.y)) / 2 });
    if (!image) return null;
    out.push(image);
  }
  return out;
}

/** The painted markings in metres: straight lines and arcs, for the diagram and the on-video check. */
export function pitchMarkings(pitchLength = 105, pitchWidth = 68): Point[][] {
  const length = size(pitchLength, 105), side = size(pitchWidth, 68) / 2, half = length / 2;
  const lines: Point[][] = [];
  const box = (x: number, depth: number, goalY: number, dir: number) => lines.push([{ x: -x, y: goalY }, { x: -x, y: goalY + dir * depth }, { x, y: goalY + dir * depth }, { x, y: goalY }]);
  const arc = (cx: number, cy: number, r: number, from: number, to: number) => lines.push(Array.from({ length: 33 }, (_, i) => ({ x: cx + Math.cos(from + ((to - from) * i) / 32) * r, y: cy + Math.sin(from + ((to - from) * i) / 32) * r })));
  lines.push([{ x: -side, y: 0 }, { x: side, y: 0 }, { x: side, y: length }, { x: -side, y: length }, { x: -side, y: 0 }]);
  lines.push([{ x: -side, y: half }, { x: side, y: half }]);
  arc(0, half, 9.15, 0, Math.PI * 2);
  const open = Math.asin(5.5 / 9.15);
  for (const [goalY, dir] of [[0, 1], [length, -1]] as const) {
    box(20.16, 16.5, goalY, dir);
    box(9.16, 5.5, goalY, dir);
    arc(0, goalY + dir * 11, 9.15, dir > 0 ? open : -open, dir > 0 ? Math.PI - open : -(Math.PI - open));
  }
  return lines;
}

/** The pitch markings as this reading places them in the picture; they must sit on the real lines. */
export function gridLines(view: PitchView, calibration: PitchCalibration): Point[][] {
  const out: Point[][] = [];
  for (const line of pitchMarkings(calibration.pitchLength, calibration.pitchWidth)) {
    let run: Point[] = [];
    const flush = () => { if (run.length > 1) out.push(run); run = []; };
    for (let i = 0; i < line.length; i += 1) {
      const a = line[i]!, b = line[i + 1];
      const steps = b ? 12 : 1;
      for (let n = 0; n < steps; n += 1) {
        const p = toImage(view, b ? { x: a.x + ((b.x - a.x) * n) / steps, y: a.y + ((b.y - a.y) * n) / steps } : a);
        if (p && p.x > -1 && p.x < 2 && p.y > -1 && p.y < 2) run.push(p);
        else flush();
      }
    }
    flush();
  }
  return out;
}

/** What a selected drawing measures on the read pitch, in words; null when it measures nothing. */
export function measuredSummary(annotation: Annotation, view: PitchView): string | null {
  if ("box" in annotation) {
    const b = annotation.box;
    if (annotation.kind === "ring" || annotation.kind === "neon_ring" || annotation.kind === "disc_ring") {
      const r = metresBetween(view, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: b.x + b.width, y: b.y + b.height / 2 });
      return r == null ? null : `Radius ${formatMetres(r)}`;
    }
    if ((annotation.kind === "rectangle" || annotation.kind === "ellipse") && annotation.layer === "ground") {
      const rect = groundRectangle(view, { x: b.x, y: b.y }, { x: b.x + b.width, y: b.y + b.height });
      return rect ? `${formatMetres(rect.along)} × ${formatMetres(rect.across)}` : null;
    }
    return null;
  }
  if (annotation.kind === "pen" || annotation.kind === "polygon" || annotation.kind === "zone_3d") return null;
  const points = annotation.kind === "lofted_arrow" || annotation.kind === "curved_arrow" ? [annotation.points[0]!, annotation.points[annotation.points.length - 1]!] : annotation.points;
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const d = metresBetween(view, points[i - 1]!, points[i]!);
    if (d == null) return null;
    total += d;
  }
  return points.length > 1 ? `Length ${formatMetres(total)}` : null;
}


/** A visible starting quad: the chosen goal edge faces the goal in the picture, not an ambiguous left/right instruction. */
export function initialQuad(goalEdge: "left" | "right" | "top" | "bottom" = "left"): Point[] {
  const around = [{ x: 0.25, y: 0.35 }, { x: 0.7, y: 0.35 }, { x: 0.75, y: 0.72 }, { x: 0.2, y: 0.72 }];
  const edge = { top: 0, right: 1, bottom: 2, left: 3 }[goalEdge];
  return around.map((_, i) => around[(edge + i) % 4]!);
}
