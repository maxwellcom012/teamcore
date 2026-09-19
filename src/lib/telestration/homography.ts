// Pitch-plane perspective for telestration drawings.
//
// The analyst marks four points of a real ground rectangle in the frame (for
// example the four corners of the penalty box). From those we solve the 3x3
// homography that maps that ground rectangle to the image, so spotlights,
// zones and offside lines can be drawn lying on the grass instead of flat on
// the screen.
//
// Ground (pitch) coordinates are a unit square:
//   u runs along the first marked edge (p1 -> p2), i.e. across the pitch,
//   v runs along p1 -> p4, i.e. up the pitch.
// Image coordinates are normalized 0-1 of the video frame, like shape points.

import type { Point } from "./shapes";

export type Homography = readonly number[]; // 9 numbers, row major

/** The four image points the analyst marks, in order: p1, p2, p3, p4. */
export type CalibrationPoints = readonly [Point, Point, Point, Point];

const GROUND_CORNERS: CalibrationPoints = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

/** Solves a dense linear system with partial pivoting. Returns null if singular. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(m[row]![col]!) > Math.abs(m[pivot]![col]!)) pivot = row;
    }
    if (Math.abs(m[pivot]![col]!) < 1e-12) return null;
    [m[col], m[pivot]] = [m[pivot]!, m[col]!];
    const pv = m[col]![col]!;
    for (let k = col; k <= n; k++) m[col]![k]! /= pv;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = m[row]![col]!;
      if (factor === 0) continue;
      for (let k = col; k <= n; k++) m[row]![k]! -= factor * m[col]![k]!;
    }
  }
  return m.map((row) => row[n]!);
}

/**
 * Homography mapping the unit ground square to the four marked image points.
 * Returns null when the marked points are degenerate (collinear or repeated),
 * so callers keep drawing flat instead of producing nonsense.
 */
export function homographyFromPoints(points: CalibrationPoints): Homography | null {
  const rows: number[][] = [];
  const rhs: number[] = [];
  for (let i = 0; i < 4; i++) {
    const g = GROUND_CORNERS[i]!;
    const p = points[i]!;
    rows.push([g.x, g.y, 1, 0, 0, 0, -p.x * g.x, -p.x * g.y]);
    rhs.push(p.x);
    rows.push([0, 0, 0, g.x, g.y, 1, -p.y * g.x, -p.y * g.y]);
    rhs.push(p.y);
  }
  const h = solve(rows, rhs);
  if (!h || h.some((v) => !Number.isFinite(v))) return null;
  return [...h, 1];
}

/** Ground point -> image point. */
export function projectToImage(h: Homography, p: Point): Point {
  const w = h[6]! * p.x + h[7]! * p.y + h[8]!;
  const d = Math.abs(w) < 1e-9 ? 1e-9 : w;
  return {
    x: (h[0]! * p.x + h[1]! * p.y + h[2]!) / d,
    y: (h[3]! * p.x + h[4]! * p.y + h[5]!) / d,
  };
}

/** Inverse of a 3x3 matrix, or null when it cannot be inverted. */
export function invert(h: Homography): Homography | null {
  const [a, b, c, d, e, f, g, i, j] = h as unknown as number[];
  const A = e! * j! - f! * i!;
  const B = f! * g! - d! * j!;
  const C = d! * i! - e! * g!;
  const det = a! * A + b! * B + c! * C;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  const inv = [
    A,
    c! * i! - b! * j!,
    b! * f! - c! * e!,
    B,
    a! * j! - c! * g!,
    c! * d! - a! * f!,
    C,
    b! * g! - a! * i!,
    a! * e! - b! * d!,
  ].map((v) => v / det);
  return inv;
}

/** Image point -> ground point, or null when the calibration cannot be inverted. */
export function projectToGround(h: Homography, p: Point): Point | null {
  const hi = invert(h);
  if (!hi) return null;
  return projectToImage(hi, p);
}

/** Circle on the grass, returned as image-space points ready to stroke. */
export function groundCirclePath(
  h: Homography,
  centreImage: Point,
  radius: number,
  segments = 40,
): Point[] | null {
  const centre = projectToGround(h, centreImage);
  if (!centre) return null;
  const path: Point[] = [];
  for (let i = 0; i < segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    path.push(
      projectToImage(h, {
        x: centre.x + Math.cos(t) * radius,
        y: centre.y + Math.sin(t) * radius,
      }),
    );
  }
  return path;
}

/**
 * Offside line: the pitch line running across the pitch through the marked
 * point, extended well past the marked rectangle so it spans the frame.
 */
export function groundCrossLine(h: Homography, throughImage: Point): [Point, Point] | null {
  const g = projectToGround(h, throughImage);
  if (!g) return null;
  return [projectToImage(h, { x: -3, y: g.y }), projectToImage(h, { x: 4, y: g.y })];
}

/** Pitch-aligned rectangle through two marked image corners, as an image quad. */
export function groundQuad(h: Homography, a: Point, b: Point): Point[] | null {
  const ga = projectToGround(h, a);
  const gb = projectToGround(h, b);
  if (!ga || !gb) return null;
  return [
    projectToImage(h, { x: ga.x, y: ga.y }),
    projectToImage(h, { x: gb.x, y: ga.y }),
    projectToImage(h, { x: gb.x, y: gb.y }),
    projectToImage(h, { x: ga.x, y: gb.y }),
  ];
}
