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

/** A point of the painted markings whose place on the pitch is known. */
export interface Landmark {
  readonly id: string;
  readonly label: string;
  /** Metres: x across the pitch from the middle of the goal line, y away from that goal line. */
  readonly at: Point;
}

export interface PitchSetup {
  /** Up to four landmark ids, in the order they will be clicked. */
  readonly landmarks: readonly string[];
  readonly pitchLength: number;
  readonly pitchWidth: number;
  readonly wholeVideo: boolean;
}

export const PRESETS: ReadonlyArray<{ id: string; name: string; landmarks: readonly [string, string, string, string] }> = [
  { id: "penalty_area", name: "Penalty area", landmarks: ["pa_goal_l", "pa_goal_r", "pa_corner_r", "pa_corner_l"] },
  { id: "goal_area", name: "Goal area", landmarks: ["ga_goal_l", "ga_goal_r", "ga_corner_r", "ga_corner_l"] },
  { id: "box_side", name: "One side of the box", landmarks: ["pa_goal_r", "pa_corner_r", "ga_corner_r", "ga_corner_l"] },
  { id: "centre_circle", name: "Centre circle", landmarks: ["circle_l", "circle_near", "circle_r", "circle_far"] },
];

export const DEFAULT_PITCH_SETUP: PitchSetup = { landmarks: PRESETS[0]!.landmarks, pitchLength: 105, pitchWidth: 68, wholeVideo: false };

/** Seconds around its frame that a reading of a moving camera is offered for new drawings. */
export const MOMENT_SECONDS = 2;

const size = (value: number, fallback: number) => (Number.isFinite(value) && value >= 40 && value <= 130 ? value : fallback);
const ARC = Math.sqrt(9.15 * 9.15 - 5.5 * 5.5);

/** Every markable point. Left and right are as seen facing the goal; a mirrored choice measures the same. */
export function landmarks(pitchLength = 105, pitchWidth = 68): Landmark[] {
  const half = size(pitchLength, 105) / 2, side = size(pitchWidth, 68) / 2;
  const pair = (id: string, label: string, x: number, y: number): Landmark[] => [
    { id: `${id}_l`, label: `${label}, left`, at: { x: -x, y } },
    { id: `${id}_r`, label: `${label}, right`, at: { x, y } },
  ];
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
  ];
}

const turn = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

/** Pitch positions of four chosen landmarks; null when one is unknown or three lie on one line. */
export function landmarkPoints(ids: readonly string[], pitchLength: number, pitchWidth: number): Point[] | null {
  if (ids.length !== 4 || new Set(ids).size !== 4) return null;
  const all = landmarks(pitchLength, pitchWidth);
  const points: Point[] = [];
  for (const id of ids) {
    const found = all.find((l) => l.id === id);
    if (!found) return null;
    points.push(found.at);
  }
  for (const [i, j, k] of TRIPLES) if (Math.abs(turn(points[i]!, points[j]!, points[k]!)) < 0.5) return null;
  return points;
}

const TRIPLES = [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]] as const;

/** Why a choice of landmarks cannot be used yet, in words; null when it can. */
export function setupProblem(setup: PitchSetup): string | null {
  if (setup.landmarks.length < 4) return `Choose ${4 - setup.landmarks.length} more point${setup.landmarks.length === 3 ? "" : "s"} on the pitch diagram.`;
  if (!landmarkPoints(setup.landmarks, setup.pitchLength, setup.pitchWidth)) return "Three of these points are on one line. Swap one for a point off that line.";
  return null;
}

/** Solves A·x = b (8 unknowns) by elimination; null when the points do not define a view. */
function solve8(rows: number[][]): number[] | null {
  const n = 8;
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) if (Math.abs(rows[r]![col]!) > Math.abs(rows[pivot]![col]!)) pivot = r;
    if (Math.abs(rows[pivot]![col]!) < 1e-10) return null;
    [rows[col], rows[pivot]] = [rows[pivot]!, rows[col]!];
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = rows[r]![col]! / rows[col]![col]!;
      for (let c = col; c <= n; c += 1) rows[r]![c]! -= factor * rows[col]![c]!;
    }
  }
  return rows.map((row, i) => row[n]! / row[i]!);
}

function homography(from: readonly Point[], to: readonly Point[]): Matrix | null {
  const rows: number[][] = [];
  for (let i = 0; i < 4; i += 1) {
    const s = from[i]!, d = to[i]!;
    rows.push([s.x, s.y, 1, 0, 0, 0, -d.x * s.x, -d.x * s.y, d.x]);
    rows.push([0, 0, 0, s.x, s.y, 1, -d.y * s.x, -d.y * s.y, d.y]);
  }
  const h = solve8(rows);
  if (!h || h.some((v) => !Number.isFinite(v))) return null;
  return [h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, h[6]!, h[7]!, 1];
}

function invert(m: Matrix): Matrix | null {
  const [a, b, c, d, e, f, g, h, i] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (Math.abs(det) < 1e-14) return null;
  return [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det, (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det, (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det];
}

function apply(m: Matrix, p: Point): Point | null {
  const w = m[6] * p.x + m[7] * p.y + m[8];
  // Behind the camera or on the horizon: there is no such point in the picture.
  if (!(w > 1e-9)) return null;
  return { x: (m[0] * p.x + m[1] * p.y + m[2]) / w, y: (m[3] * p.x + m[4] * p.y + m[5]) / w };
}

/**
 * The marked picture points must be arranged like the pitch points (or their
 * mirror image): a mis-clicked or swapped point breaks that and is refused.
 */
export function cornersUsable(pitch: readonly Point[], image: readonly Point[]): boolean {
  if (pitch.length !== 4 || image.length !== 4) return false;
  let sign = 0;
  for (const [i, j, k] of TRIPLES) {
    const seen = turn(image[i]!, image[j]!, image[k]!);
    if (Math.abs(seen) < 1e-6) return false;
    const match = Math.sign(seen) * Math.sign(turn(pitch[i]!, pitch[j]!, pitch[k]!));
    if (sign && match !== sign) return false;
    sign = match;
  }
  return true;
}

/** The usable view of a reading; null when its points cannot be those markings on flat grass. */
export function pitchView(calibration: PitchCalibration): PitchView | null {
  const metres = landmarkPoints(calibration.landmarks, calibration.pitchLength, calibration.pitchWidth);
  if (!metres || !cornersUsable(metres, calibration.corners)) return null;
  const toImage = homography(metres, calibration.corners);
  const toPitch = toImage && invert(toImage);
  if (!toImage || !toPitch) return null;
  // Every marked point must be in front of the camera.
  if (metres.some((p) => !apply(toImage, p))) return null;
  return { id: calibration.id, toImage, toPitch };
}

export function pitchViews(calibrations: readonly PitchCalibration[] | undefined): Map<string, PitchView> {
  const views = new Map<string, PitchView>();
  for (const calibration of calibrations ?? []) {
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
  const usable = (calibrations ?? []).filter((c) => pitchView(c));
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
