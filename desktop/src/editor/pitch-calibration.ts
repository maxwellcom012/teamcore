import type { Annotation, PitchCalibration, PitchReference, Point } from "../core/contracts/telestration-engine";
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

export interface ReferenceShape {
  readonly name: string;
  readonly sideA: number;
  readonly sideB: number;
  /** What to click, corner by corner. */
  readonly corners: readonly [string, string, string, string];
}

export interface PitchSetup {
  readonly reference: PitchReference;
  readonly pitchLength: number;
  readonly pitchWidth: number;
  readonly customA: number;
  readonly customB: number;
  readonly wholeVideo: boolean;
}

export const DEFAULT_PITCH_SETUP: PitchSetup = { reference: "penalty_area", pitchLength: 105, pitchWidth: 68, customA: 10, customB: 10, wholeVideo: false };

/** Seconds around its frame that a reading of a moving camera is offered for new drawings. */
export const MOMENT_SECONDS = 2;

const size = (value: number, fallback: number) => (Number.isFinite(value) && value > 0 ? value : fallback);

export function referenceShape(setup: PitchSetup): ReferenceShape {
  const length = size(setup.pitchLength, 105), width = size(setup.pitchWidth, 68);
  switch (setup.reference) {
    case "penalty_area":
      return { name: "Penalty area", sideA: 40.32, sideB: 16.5, corners: ["where the penalty area meets the goal line", "the other point where it meets the goal line", "the penalty-area corner next to point 2", "the last penalty-area corner"] };
    case "goal_area":
      return { name: "Goal area", sideA: 18.32, sideB: 5.5, corners: ["where the goal area meets the goal line", "the other point where it meets the goal line", "the goal-area corner next to point 2", "the last goal-area corner"] };
    case "half_pitch":
      return { name: "Half pitch", sideA: width, sideB: length / 2, corners: ["a corner flag", "the other corner flag on the same goal line", "the end of the halfway line on the side of point 2", "the other end of the halfway line"] };
    case "full_pitch":
      return { name: "Full pitch", sideA: width, sideB: length, corners: ["a corner flag", "the other corner flag on the same goal line", "the corner flag at the far end on the side of point 2", "the last corner flag"] };
    default:
      return { name: "Custom rectangle", sideA: size(setup.customA, 10), sideB: size(setup.customB, 10), corners: ["first corner", "second corner (end of the first side)", "third corner (end of the second side)", "fourth corner"] };
  }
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

/** The four corners must go round a real four-sided shape without crossing. */
export function cornersUsable(corners: readonly Point[]): boolean {
  if (corners.length !== 4) return false;
  let sign = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = corners[i]!, b = corners[(i + 1) % 4]!, c = corners[(i + 2) % 4]!;
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-6) return false;
    if (sign && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  return true;
}

/** The usable view of a reading; null when its corners cannot be a rectangle on the grass. */
export function pitchView(calibration: PitchCalibration): PitchView | null {
  if (!(calibration.sideA > 0) || !(calibration.sideB > 0) || !cornersUsable(calibration.corners)) return null;
  const metres = [{ x: 0, y: 0 }, { x: calibration.sideA, y: 0 }, { x: calibration.sideA, y: calibration.sideB }, { x: 0, y: calibration.sideB }];
  const toImage = homography(metres, calibration.corners);
  const toPitch = toImage && invert(toImage);
  if (!toImage || !toPitch) return null;
  // The whole marked rectangle must be in front of the camera.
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

/** Check grid over the marked rectangle and a margin around it: lines every `step` metres. */
export function gridLines(view: PitchView, calibration: PitchCalibration, step = 5, margin = 10): Array<{ points: Point[]; edge: boolean }> {
  const lines: Array<{ points: Point[]; edge: boolean }> = [];
  const { sideA, sideB } = calibration;
  const trace = (from: Point, to: Point, edge: boolean) => {
    let run: Point[] = [];
    for (let i = 0; i <= 16; i += 1) {
      const p = toImage(view, { x: from.x + ((to.x - from.x) * i) / 16, y: from.y + ((to.y - from.y) * i) / 16 });
      if (p && p.x > -1 && p.x < 2 && p.y > -1 && p.y < 2) run.push(p);
      else { if (run.length > 1) lines.push({ points: run, edge }); run = []; }
    }
    if (run.length > 1) lines.push({ points: run, edge });
  };
  const marks = (side: number) => {
    const values = new Set<number>([0, side]);
    for (let v = -Math.floor(margin / step) * step; v <= side + margin + 1e-6; v += step) values.add(Number(v.toFixed(4)));
    return [...values];
  };
  for (const x of marks(sideA)) trace({ x, y: -margin }, { x, y: sideB + margin }, x === 0 || x === sideA);
  for (const y of marks(sideB)) trace({ x: -margin, y }, { x: sideA + margin, y }, y === 0 || y === sideB);
  return lines;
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
