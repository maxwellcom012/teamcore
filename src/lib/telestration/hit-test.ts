// Selection helpers for the telestration editor. Distances are in normalized
// frame units, adjusted by the frame aspect so the tolerance feels equal on
// both axes.

import type { Point, Shape } from "./shapes";

function dist(a: Point, b: Point, aspect: number): number {
  const dx = (a.x - b.x) * aspect;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function distToSegment(p: Point, a: Point, b: Point, aspect: number): number {
  const ax = a.x * aspect;
  const bx = b.x * aspect;
  const pxx = p.x * aspect;
  const dx = bx - ax;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(pxx - ax, p.y - a.y);
  let t = ((pxx - ax) * dx + (p.y - a.y) * dy) / lenSq;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(pxx - (ax + t * dx), p.y - (a.y + t * dy));
}

function pointInPolygon(point: Point, points: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if (!a || !b) continue;
    const crosses = a.y > point.y !== b.y > point.y;
    if (crosses && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y || 1e-9) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** Shortest distance from a point to a shape. */
export function distanceToShape(point: Point, shape: Shape, aspect = 16 / 9): number {
  const pts = shape.points;
  if (pts.length === 0) return Number.POSITIVE_INFINITY;
  if (pts.length === 1 || shape.kind === "text" || shape.kind === "counter") {
    return dist(point, pts[0]!, aspect);
  }
  if (shape.kind === "rect") {
    const a = pts[0]!;
    const b = pts[pts.length - 1]!;
    const corners: Point[] = [
      { x: a.x, y: a.y },
      { x: b.x, y: a.y },
      { x: b.x, y: b.y },
      { x: a.x, y: b.y },
    ];
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i < corners.length; i++) {
      best = Math.min(best, distToSegment(point, corners[i]!, corners[(i + 1) % 4]!, aspect));
    }
    const inside =
      point.x >= Math.min(a.x, b.x) &&
      point.x <= Math.max(a.x, b.x) &&
      point.y >= Math.min(a.y, b.y) &&
      point.y <= Math.max(a.y, b.y);
    return inside ? 0 : best;
  }
  if ((shape.kind === "polygon" || shape.kind === "player_mask") && pts.length > 2 && pointInPolygon(point, pts)) {
    return 0;
  }
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < pts.length - 1; i++) {
    best = Math.min(best, distToSegment(point, pts[i]!, pts[i + 1]!, aspect));
  }
  if ((shape.kind === "polygon" || shape.kind === "player_mask") && pts.length > 2) {
    best = Math.min(best, distToSegment(point, pts[pts.length - 1]!, pts[0]!, aspect));
  }
  return best;
}

/** Topmost shape within tolerance of the point, or null. */
export function hitTest(
  point: Point,
  shapes: Shape[],
  tolerance = 0.02,
  aspect = 16 / 9,
): Shape | null {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const shape = shapes[i]!;
    if (distanceToShape(point, shape, aspect) <= tolerance) return shape;
  }
  return null;
}

/** Moves every point of a shape by a normalized delta. */
export function moveShape(shape: Shape, dx: number, dy: number): Shape {
  return { ...shape, points: shape.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
}
