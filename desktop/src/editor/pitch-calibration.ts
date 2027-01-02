import type { Annotation, PitchCalibration, PitchPin, Point } from "../core/contracts/telestration-engine";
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
  /** Placed by eye from fewer than four pins: right for perspective, never for metres. */
  readonly approximate?: boolean;
}

/** Which part of the pitch the picture shows; it only chooses where the outline starts. */
export type PitchRegion = "left" | "centre" | "right" | "behind";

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
  readonly region?: PitchRegion;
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
  if (calibration && Array.isArray(calibration.pins)) return pinView(calibration);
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

/** Metres for a label: only an exact reading may state a distance. */
export function measuredBetween(view: PitchView, a: Point, b: Point): number | null {
  return view.approximate ? null : metresBetween(view, a, b);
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
  if (view.approximate) return null;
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


/* ── Dragged-outline reading ─────────────────────────────────────────────────
 * The whole pitch outline is shown over the video. The analyst grabs any
 * marking and drags it onto the same marking in the picture; each grab is a
 * pin. One pin moves the outline, two also turn and size it, three shear it,
 * and four or more on different lines fix the true perspective.
 */

/** Picture width over height assumed while placing an outline by eye; exact readings do not depend on it. */
const ASPECT = 16 / 9;
export const MAX_PINS = 12;
/** Pins needed before a reading may be applied, and before it measures metres. */
export const MIN_PINS = 2;

const finitePoint = (p: Point | undefined): p is Point => !!p && Number.isFinite(p.x) && Number.isFinite(p.y);

function multiply(a: Matrix, b: Matrix): Matrix {
  const out: number[] = [];
  for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) out.push(a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!);
  return out as unknown as Matrix;
}

const asMatrix = (values: readonly number[] | undefined): Matrix | null =>
  Array.isArray(values) && values.length === 9 && values.every(Number.isFinite) ? (values as unknown as Matrix) : null;

/** Picture -> pitch through exact point pairs (four or more). */
function pointFit(pitch: readonly Point[], image: readonly Point[]): Matrix | null {
  return fit(pitch.map((at, i) => ({ id: String(i), label: "", at })), image);
}

const validLine = (line: PitchPin["line"]): line is NonNullable<PitchPin["line"]> => !!line && (line.axis === "x" || line.axis === "y") && Number.isFinite(line.value);
const validCircle = (circle: PitchPin["circle"]): circle is NonNullable<PitchPin["circle"]> => !!circle && finitePoint(circle.centre) && Number.isFinite(circle.radius) && circle.radius > 0;
/** How many coordinates a pin fixes: a corner fixes two, a pin sliding along a line or circle fixes one. */
const fixes = (pin: PitchPin) => (validLine(pin.line) || validCircle(pin.circle) ? 1 : 2);

/** How far (metres) each pin's picture point is from the marking it was grabbed on, under picture -> pitch `m`. */
function misses(m: Matrix, pins: readonly PitchPin[]): number[] | null {
  const out: number[] = [];
  for (const pin of pins) {
    const p = apply(m, pin.image);
    if (!p) return null;
    if (validLine(pin.line)) out.push((pin.line.axis === "x" ? p.x : p.y) - pin.line.value);
    else if (validCircle(pin.circle)) out.push(Math.hypot(p.x - pin.circle.centre.x, p.y - pin.circle.centre.y) - pin.circle.radius);
    else out.push(p.x - pin.pitch.x, p.y - pin.pitch.y);
  }
  return out;
}

/** Gaussian elimination; null when the equations do not pin the unknowns down. */
function solveLinear(matrix: readonly number[][], right: readonly number[]): number[] | null {
  const n = right.length;
  const rows = matrix.map((row, i) => [...row, right[i]!]);
  const scale = Math.max(...rows.map((row) => Math.max(...row.slice(0, n).map(Math.abs))), 1e-300);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) if (Math.abs(rows[r]![col]!) > Math.abs(rows[pivot]![col]!)) pivot = r;
    if (!(Math.abs(rows[pivot]![col]!) > scale * 1e-13)) return null;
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

const fromParams = (p: readonly number[]): Matrix => [p[0]!, p[1]!, p[2]!, p[3]!, p[4]!, p[5]!, p[6]!, p[7]!, 1];
const square = (values: readonly number[]) => values.reduce((sum, v) => sum + v * v, 0);

/** Normal equations of the misses around `params`: [JᵀJ, Jᵀ]. */
function normal(params: readonly number[], pins: readonly PitchPin[], at: readonly number[]): { jtj: number[][]; jt: number[][] } | null {
  const columns: number[][] = [];
  for (let k = 0; k < 8; k += 1) {
    const step = 1e-6 * Math.max(Math.abs(params[k]!), k < 6 ? 1 : 0.01);
    const up = misses(fromParams(params.map((v, i) => (i === k ? v + step : v))), pins);
    const down = misses(fromParams(params.map((v, i) => (i === k ? v - step : v))), pins);
    if (!up || !down || up.length !== at.length) return null;
    columns.push(up.map((v, i) => (v - down[i]!) / (2 * step)));
  }
  return { jt: columns, jtj: columns.map((a) => columns.map((b) => a.reduce((sum, v, i) => sum + v * b[i]!, 0))) };
}

/**
 * Picture -> pitch that puts every pin on its marking, found by stepping from `start`
 * (pins on lines and circles slide, so this cannot be solved in one go).
 */
function refine(pins: readonly PitchPin[], start: Matrix): { toPitch: Matrix; worst: number } | null {
  if (!(Math.abs(start[8]) > 1e-12)) return null;
  let params = start.slice(0, 8).map((v) => v / start[8]);
  let miss = misses(fromParams(params), pins);
  if (!miss) return null;
  let cost = square(miss), damping = 1e-3;
  for (let round = 0; round < 80; round += 1) {
    const eq = normal(params, pins, miss);
    if (!eq) break;
    const pull = eq.jt.map((column) => -column.reduce((sum, v, i) => sum + v * miss![i]!, 0));
    let better = false, gain = 0;
    for (let attempt = 0; attempt < 10 && !better; attempt += 1) {
      const step = solveLinear(eq.jtj.map((row, i) => row.map((v, j) => (i === j ? v * (1 + damping) + 1e-12 : v))), pull);
      const next = step && params.map((v, i) => v + step[i]!);
      const nextMiss = next && misses(fromParams(next), pins);
      if (next && nextMiss && square(nextMiss) < cost) {
        gain = cost - square(nextMiss);
        params = next; miss = nextMiss; cost = cost - gain; damping = Math.max(damping / 5, 1e-10); better = true;
      } else damping *= 6;
    }
    if (!better || gain < 1e-13 * (1 + cost)) break;
  }
  return { toPitch: fromParams(params), worst: Math.max(...miss.map(Math.abs)) };
}

/**
 * Whether the pins really fix the pitch: nudging them by a couple of pixels must not move the grass around
 * them by metres. Points that share one line, or too few different markings, fail this and stay a placement by eye.
 */
function steady(pins: readonly PitchPin[], toPitch: Matrix): boolean {
  const params = toPitch.slice(0, 8).map((v) => v / toPitch[8]);
  const miss = misses(toPitch, pins);
  const eq = miss && normal(params, pins, miss);
  if (!miss || !eq) return false;
  const cx = pins.reduce((sum, pin) => sum + pin.image.x, 0) / pins.length, cy = pins.reduce((sum, pin) => sum + pin.image.y, 0) / pins.length;
  const probes = [[-0.02, -0.026], [0.02, -0.026], [0.02, 0.026], [-0.02, 0.026]].map(([dx, dy]) => ({ x: cx + dx!, y: cy + dy! }));
  const reference = probes.map((probe) => apply(toPitch, probe));
  if (reference.some((r) => !r)) return false;
  for (const flip of [0, 1]) {
    const nudged = pins.map((pin, i) => ({ ...pin, image: { x: pin.image.x + ((i + flip) % 2 ? 0.002 : -0.002), y: pin.image.y + ((Math.floor(i / 2) + flip) % 2 ? 0.0025 : -0.0025) } }));
    const shifted = misses(toPitch, nudged);
    if (!shifted) return false;
    const change = shifted.map((v, i) => v - miss[i]!);
    // The change of reading this nudge causes, with no damping: a freedom the pins leave open shows up as a huge move.
    const step = solveLinear(eq.jtj, eq.jt.map((column) => -column.reduce((sum, v, i) => sum + v * change[i]!, 0)));
    if (!step) return false;
    const moved = fromParams(params.map((v, i) => v + step[i]!));
    for (const [i, probe] of probes.entries()) {
      const q = apply(moved, probe), r = reference[i]!;
      if (!q || !(Math.hypot(q.x - r.x, q.y - r.y) <= 3)) return false;
    }
  }
  return true;
}

/** The furthest a pin may sit from its marking (metres) for the reading to count as exact. */
const PIN_TOLERANCE = 1.5;

/**
 * A typical match camera looking at one part of the pitch: pitch metres -> picture.
 * It is only where the outline starts before it is dragged into place.
 */
export function baseView(region: PitchRegion = "centre", pitchLength = 105, pitchWidth = 68): readonly number[] {
  const length = size(pitchLength, 105), side = size(pitchWidth, 68) / 2;
  const shot = {
    left: { eye: [side + 36, length / 2, 18], aim: [-2, 15], zoom: 1.75 },
    centre: { eye: [side + 36, length / 2, 18], aim: [2, length / 2], zoom: 1.15 },
    right: { eye: [side + 36, length / 2, 18], aim: [-2, length - 15], zoom: 1.75 },
    behind: { eye: [0, -30, 15], aim: [0, 24], zoom: 1.2 },
  }[region] ?? { eye: [side + 36, length / 2, 18], aim: [2, length / 2], zoom: 1.15 };
  const [ex, ey, ez] = shot.eye as [number, number, number];
  const fx = shot.aim[0]! - ex, fy = shot.aim[1]! - ey, fz = -ez;
  const fl = Math.hypot(fx, fy, fz), f = [fx / fl, fy / fl, fz / fl] as const;
  // right = forward × up, down = forward × right.
  const rl = Math.hypot(f[1], f[0]), right = [f[1] / rl, -f[0] / rl, 0] as const;
  const down = [f[1] * right[2] - f[2] * right[1], f[2] * right[0] - f[0] * right[2], f[0] * right[1] - f[1] * right[0]] as const;
  const see = (p: Point): Point => {
    const d = [p.x - ex, p.y - ey, -ez] as const;
    const depth = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
    return { x: 0.5 + (shot.zoom * (d[0] * right[0] + d[1] * right[1])) / depth, y: 0.5 + (shot.zoom * ASPECT * (d[0] * down[0] + d[1] * down[1] + d[2] * down[2])) / depth };
  };
  const ground = [[-12, -12], [12, -12], [12, 12], [-12, 12]].map(([dx, dy]) => ({ x: shot.aim[0]! + dx!, y: shot.aim[1]! + dy! }));
  const back = pointFit(ground, ground.map(see));
  const forward = back && invert(back);
  return forward ? [...forward] : [0.012, 0.004, 0.5, -0.001, 0.02, 0.3, 0.004, 0.012, 1.2];
}

/** Picture move (shift, turn and size, or shear) that carries `from` onto `to`, least squares; works in square pixels. */
function pictureMove(from: readonly Point[], to: readonly Point[]): Matrix {
  const n = from.length;
  const identity: Matrix = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (!n) return identity;
  const src = from.map((p) => ({ x: p.x * ASPECT, y: p.y })), dst = to.map((p) => ({ x: p.x * ASPECT, y: p.y }));
  const mean = (points: readonly Point[]) => ({ x: points.reduce((s, p) => s + p.x, 0) / n, y: points.reduce((s, p) => s + p.y, 0) / n });
  const cs = mean(src), cd = mean(dst);
  let sxx = 0, sxy = 0, syy = 0, axx = 0, axy = 0, ayx = 0, ayy = 0;
  for (let i = 0; i < n; i += 1) {
    const sx = src[i]!.x - cs.x, sy = src[i]!.y - cs.y, dx = dst[i]!.x - cd.x, dy = dst[i]!.y - cd.y;
    sxx += sx * sx; sxy += sx * sy; syy += sy * sy;
    axx += dx * sx; axy += dx * sy; ayx += dy * sx; ayy += dy * sy;
  }
  let a = 1, b = 0, c = 0, d = 1;
  const spread = sxx + syy, det = sxx * syy - sxy * sxy;
  if (n >= 3 && det > spread * spread * 1e-3) {
    // Not on one line: a full shear fit.
    a = (axx * syy - axy * sxy) / det; b = (axy * sxx - axx * sxy) / det;
    c = (ayx * syy - ayy * sxy) / det; d = (ayy * sxx - ayx * sxy) / det;
  } else if (n >= 2 && spread > 1e-9) {
    // Turn and size only.
    a = (axx + ayy) / spread; c = (ayx - axy) / spread; b = -c; d = a;
  }
  const tx = cd.x - a * cs.x - b * cs.y, ty = cd.y - c * cs.x - d * cs.y;
  return [a, b / ASPECT, tx / ASPECT, c * ASPECT, d, ty, 0, 0, 1];
}

const usablePins = (pins: readonly PitchPin[] | undefined): PitchPin[] =>
  (Array.isArray(pins) ? pins : []).filter((pin) => pin && finitePoint(pin.pitch) && finitePoint(pin.image)).slice(0, MAX_PINS);

/** The view of a dragged-outline reading; null only when its stored numbers are unusable. */
function pinView(calibration: PitchCalibration): PitchView | null {
  if (typeof calibration.id !== "string" || !Number.isFinite(calibration.frame)) return null;
  const pins = usablePins(calibration.pins);
  // By eye first: the starting outline shifted, turned, sized or sheared so each pin sits where it was dropped.
  const base = asMatrix(calibration.base) ?? asMatrix(baseView("centre", calibration.pitchLength, calibration.pitchWidth));
  if (!base) return null;
  const from: Point[] = [], to: Point[] = [];
  for (const pin of pins) {
    const seen = apply(base, pin.pitch);
    if (seen) { from.push(seen); to.push(pin.image); }
  }
  const eyeImage = multiply(pictureMove(from, to), base);
  const eyePitch = invert(eyeImage);
  if (!eyePitch || !eyeImage.every(Number.isFinite)) return null;
  if (pins.reduce((sum, pin) => sum + fixes(pin), 0) >= 8) {
    // Exact: every pin on its own marking. Corners are fixed points; pins along lines and circles may slide.
    const corners = pins.filter((pin) => fixes(pin) === 2);
    const direct = corners.length >= 4 ? pointFit(corners.map((p) => p.pitch), corners.map((p) => p.image)) : null;
    let best: { toPitch: Matrix; worst: number } | null = null;
    for (const start of [direct, eyePitch]) {
      const found = start && refine(pins, start);
      if (found && (!best || found.worst < best.worst)) best = found;
    }
    const toImage = best && invert(best.toPitch);
    const infront = !!best && !!toImage && pins.every((pin) => !!apply(best.toPitch, pin.image)) && toImage.every(Number.isFinite);
    if (best && toImage && infront) {
      if (best.worst <= PIN_TOLERANCE && steady(pins, best.toPitch)) return { id: calibration.id, toImage, toPitch: best.toPitch };
    }
  }
  return { id: calibration.id, toImage: eyeImage, toPitch: eyePitch, approximate: true };
}

/** A fresh outline over the picture, with nothing pinned yet. */
export function startReading(id: string, frame: number, setup: PitchSetup): PitchCalibration {
  return { id, frame, landmarks: [], corners: [], pitchLength: setup.pitchLength, pitchWidth: setup.pitchWidth, wholeVideo: setup.wholeVideo, pins: [], base: baseView(setup.region ?? "centre", setup.pitchLength, setup.pitchWidth) };
}

/** Any saved reading as a dragged outline, so older four-corner readings are adjusted the same way. */
export function asPinReading(calibration: PitchCalibration): PitchCalibration | null {
  if (Array.isArray(calibration.pins)) return pitchView(calibration) ? calibration : null;
  const view = pitchView(calibration);
  const marks = view && chosen(calibration.landmarks, calibration.pitchLength, calibration.pitchWidth);
  if (!view || !marks) return null;
  const pins: PitchPin[] = marks.map((mark, i) => ({ pitch: mark.at, image: calibration.corners[i]!, ...(mark.line ? { line: { axis: mark.line.axis, value: mark.line.value } } : {}) }));
  return { ...calibration, landmarks: [], corners: [], pins, base: [...view.toImage] };
}

/** What was grabbed: the pitch point in metres, and the straight line or circle it slides along when it is not a corner. */
export interface MarkingGrab { readonly pitch: Point; readonly line?: NonNullable<PitchPin["line"]>; readonly circle?: NonNullable<PitchPin["circle"]> }

/** Where curved markings meet straight ones: recognisable spots that are grabbed as exact points. */
function crossings(pitchLength: number, pitchWidth: number): Point[] {
  const length = size(pitchLength, 105), half = length / 2;
  void pitchWidth;
  return [{ x: -9.15, y: half }, { x: 9.15, y: half }, { x: -ARC, y: 16.5 }, { x: ARC, y: 16.5 }, { x: -ARC, y: length - 16.5 }, { x: ARC, y: length - 16.5 }];
}

/**
 * The pitch marking under a picture point; corners and crossings win over the middle of a line.
 * Null when no marking is within `reach` (a fraction of the picture height).
 */
export function snapToMarkings(view: PitchView, calibration: Pick<PitchCalibration, "pitchLength" | "pitchWidth">, at: Point, reach = 0.03): MarkingGrab | null {
  let along: MarkingGrab | null = null, alongGap = reach, corner: Point | null = null, cornerGap = reach * 0.6;
  const gap = (metres: Point) => {
    const seen = toImage(view, metres);
    return seen ? Math.hypot((seen.x - at.x) * ASPECT, seen.y - at.y) : Infinity;
  };
  const length = size(calibration.pitchLength, 105);
  const centres = [{ x: 0, y: length / 2 }, { x: 0, y: 11 }, { x: 0, y: length - 11 }];
  for (const point of crossings(calibration.pitchLength, calibration.pitchWidth)) {
    const d = gap(point);
    if (d < cornerGap) { cornerGap = d; corner = point; }
  }
  for (const run of pitchMarkings(calibration.pitchLength, calibration.pitchWidth)) {
    // Straight runs are the boundary, halfway line and boxes; the circle and penalty arcs are sampled curves.
    const straight = run.length <= 5;
    const centre = straight ? null : centres.find((c) => Math.abs(Math.hypot(run[0]!.x - c.x, run[0]!.y - c.y) - 9.15) < 1e-6) ?? null;
    for (let i = 0; i < run.length; i += 1) {
      const a = run[i]!, b = run[i + 1];
      const d = gap(a);
      if (straight && d < cornerGap) { cornerGap = d; corner = a; }
      if (!b) continue;
      const line = !straight ? null : a.x === b.x ? { axis: "x" as const, value: a.x } : a.y === b.y ? { axis: "y" as const, value: a.y } : null;
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.5));
      for (let n = straight ? 1 : 0; n < steps; n += 1) {
        const metres = { x: a.x + ((b.x - a.x) * n) / steps, y: a.y + ((b.y - a.y) * n) / steps };
        const g = gap(metres);
        if (g < alongGap) { alongGap = g; along = line ? { pitch: metres, line } : centre ? { pitch: metres, circle: { centre, radius: 9.15 } } : { pitch: metres }; }
      }
    }
  }
  return corner ? { pitch: corner } : along;
}

const replacePins = (calibration: PitchCalibration, pins: readonly PitchPin[]): PitchCalibration => ({ ...calibration, pins });

/** Grab a marking: a new pin where the outline currently shows that point. Null when the limit is reached. */
export function addPin(calibration: PitchCalibration, pitch: Point, image: Point, on?: Pick<MarkingGrab, "line" | "circle">): PitchCalibration | null {
  const pins = usablePins(calibration.pins);
  const slide = validLine(on?.line) ? { line: on.line } : validCircle(on?.circle) ? { circle: on.circle } : {};
  return pins.length >= MAX_PINS ? null : replacePins(calibration, [...pins, { pitch, image, ...slide }]);
}

export function movePin(calibration: PitchCalibration, index: number, image: Point): PitchCalibration {
  if (!finitePoint(image)) return calibration;
  const clamped = { x: Math.min(1.5, Math.max(-0.5, image.x)), y: Math.min(1.5, Math.max(-0.5, image.y)) };
  return replacePins(calibration, usablePins(calibration.pins).map((pin, i) => (i === index ? { ...pin, image: clamped } : pin)));
}

/** Remove one pin; the outline keeps its current place so nothing jumps. */
export function removePin(calibration: PitchCalibration, index: number): PitchCalibration {
  const pins = usablePins(calibration.pins);
  if (!pins[index]) return calibration;
  const view = pitchView(calibration);
  return { ...calibration, pins: pins.filter((_, i) => i !== index), ...(view ? { base: [...view.toImage] } : {}) };
}

/** What a draft reading can do yet, for the panel. */
export function readingState(calibration: PitchCalibration | null): { pins: number; exact: boolean; ready: boolean } {
  const pins = calibration ? usablePins(calibration.pins).length : 0;
  const view = calibration ? pitchView(calibration) : null;
  return { pins, exact: !!view && !view.approximate, ready: !!view && pins >= MIN_PINS };
}
