import type { Point } from "../core/contracts/telestration-engine";

export function cubicAt(p0: Point, c1: Point, c2: Point, p1: Point, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return { x: a * p0.x + b * c1.x + c * c2.x + d * p1.x, y: a * p0.y + b * c1.y + c * c2.y + d * p1.y };
}

/** Initial control points: a gentle, visible bend perpendicular to the drag. */
export function defaultControls(start: Point, end: Point, bend = 0.25): [Point, Point] {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const nx = -dy * bend;
  const ny = dx * bend;
  return [
    { x: start.x + dx / 3 + nx, y: start.y + dy / 3 + ny },
    { x: start.x + (2 * dx) / 3 + nx, y: start.y + (2 * dy) / 3 + ny },
  ];
}

/** Arrowhead triangle at `tip`, pointing away from `from`. */
export function arrowHead(from: Point, tip: Point, length: number, width: number): number[] {
  const angle = Math.atan2(tip.y - from.y, tip.x - from.x);
  const bx = tip.x - Math.cos(angle) * length;
  const by = tip.y - Math.sin(angle) * length;
  const px = Math.sin(angle) * (width / 2);
  const py = -Math.cos(angle) * (width / 2);
  return [tip.x, tip.y, bx + px, by + py, bx - px, by - py];
}

/** Drops pen points closer than `minDistance` px to keep freehand strokes light. */
export function simplify(points: readonly Point[], minDistance: number): Point[] {
  if (points.length <= 2) return [...points];
  const out: Point[] = [points[0]!];
  for (let i = 1; i < points.length - 1; i += 1) {
    const last = out[out.length - 1]!;
    if (Math.hypot(points[i]!.x - last.x, points[i]!.y - last.y) >= minDistance) out.push(points[i]!);
  }
  out.push(points[points.length - 1]!);
  return out;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function dashArray(style: "solid" | "dashed" | "dotted", strokeWidth: number): number[] | undefined {
  if (style === "dashed") return [strokeWidth * 3.5, strokeWidth * 2.5];
  if (style === "dotted") return [0.1, strokeWidth * 2.2];
  return undefined;
}
