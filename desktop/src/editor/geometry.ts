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

/** Point on a curve that leaves `start`, passes through `apex` at its middle and lands on `end`. */
export function arcAt(start: Point, apex: Point, end: Point, t: number): Point {
  const cx = 2 * apex.x - (start.x + end.x) / 2;
  const cy = 2 * apex.y - (start.y + end.y) / 2;
  const u = 1 - t;
  return { x: u * u * start.x + 2 * u * t * cx + t * t * end.x, y: u * u * start.y + 2 * u * t * cy + t * t * end.y };
}

/**
 * Outline of a tapered arrow that follows `path` (pixels): thin at the tail,
 * wide at the front, closed by an arrowhead. Returns a flat polygon.
 */
export function ribbonOutline(path: readonly Point[], tailWidth: number, frontWidth: number, headLength: number, headWidth: number): number[] {
  if (path.length < 2) return [];
  const lengths = [0];
  for (let i = 1; i < path.length; i += 1) lengths.push(lengths[i - 1]! + distance(path[i - 1]!, path[i]!));
  const total = lengths[lengths.length - 1]!;
  if (total <= 0) return [];
  const tip = path[path.length - 1]!;
  const head = Math.min(Math.max(0, headLength), total * 0.75);
  const bodyEnd = total - head;
  const left: number[] = [], right: number[] = [];
  let base = path[0]!, normal = { x: 0, y: 0 };
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1]!, q = path[i]!;
    const segment = lengths[i]! - lengths[i - 1]!;
    if (!segment) continue;
    normal = { x: -(q.y - p.y) / segment, y: (q.x - p.x) / segment };
    const add = (at: Point, along: number) => {
      const half = (tailWidth + (frontWidth - tailWidth) * along / total) / 2;
      left.push(at.x + normal.x * half, at.y + normal.y * half);
      right.unshift(at.x - normal.x * half, at.y - normal.y * half);
    };
    if (i === 1) add(p, 0);
    if (lengths[i]! >= bodyEnd) {
      const t = Math.max(0, (bodyEnd - lengths[i - 1]!) / segment);
      base = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
      add(base, bodyEnd);
      break;
    }
    base = q;
    add(q, lengths[i]!);
  }
  const width = Math.min(headWidth, head > 0 ? head * 2 : frontWidth);
  return [...left, base.x + normal.x * width / 2, base.y + normal.y * width / 2,
    tip.x, tip.y, base.x - normal.x * width / 2, base.y - normal.y * width / 2, ...right];
}

/** Flat points of an ellipse arc between two angles (radians, 0 = right, quarter turn = nearest the camera). */
export function ellipseArc(cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 24): number[] {
  const out: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = from + ((to - from) * i) / steps;
    out.push(cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry);
  }
  return out;
}

/** `count` equal ring segments with a gap between them; `gap` is the share of each slot left empty. */
export function ringSegments(count: number, gap: number): Array<readonly [number, number]> {
  const slot = (Math.PI * 2) / Math.max(1, count);
  const open = Math.min(0.9, Math.max(0, gap)) * slot;
  return Array.from({ length: Math.max(1, count) }, (_, i) => [i * slot + open / 2, (i + 1) * slot - open / 2] as const);
}

/**
 * Outline of an arrow lying flat on the pitch: its width is squeezed up-down
 * (`squash`, 1 = seen from above) the way the camera sees the ground.
 */
export function groundArrowOutline(start: Point, end: Point, width: number, headLength: number, headWidth: number, squash: number): number[] {
  const k = Math.min(1, Math.max(0.2, squash));
  const lift = (p: Point) => ({ x: p.x, y: p.y / k });
  const a = lift(start), b = lift(end);
  const flat = ribbonOutline([a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b], width, width, headLength, headWidth);
  return flat.map((value, i) => (i % 2 ? value * k : value));
}

/** Left edge and width of one row of a picture laid back on the pitch: narrower and shifted towards the top. */
export function perspectiveRow(t: number, width: number, height: number, depth: number): { x: number; width: number } {
  const top = 1 - 0.42 * Math.min(1, Math.max(0, depth));
  const rowWidth = width * (top + (1 - top) * t);
  return { x: (width - rowWidth) / 2 + (1 - t) * height * 0.35 * depth, width: rowWidth };
}

/** "10 RODRIGUEZ" -> shirt number and name; no leading number -> name only. */
export function splitPlayerTag(text: string): { number: string | null; name: string } {
  const match = /^\s*(\d{1,3})\s+(.*)$/.exec(text);
  return match ? { number: match[1]!, name: match[2]!.trim() } : { number: null, name: text.trim() };
}
