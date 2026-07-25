// Pure geometry helpers on normalized 0-100 coordinates.
// The pitch is modeled as a vertical rectangle: x is width (0..100),
// y is length (0..100). No side effects, no I/O.

export interface Point {
  x: number;
  y: number;
}

export function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, v));
}

export function isValidPoint(p: Point | null | undefined): p is Point {
  return (
    !!p &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    p.x >= 0 &&
    p.x <= 100 &&
    p.y >= 0 &&
    p.y <= 100
  );
}

export function distance(a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// Angle in degrees of vector a->b, measured from +y axis (up), clockwise.
// 0 = straight forward (toward y=100), 90 = right, 180 = backward, -90 = left.
export function bearingDeg(a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rad = Math.atan2(dx, dy);
  return (rad * 180) / Math.PI;
}
