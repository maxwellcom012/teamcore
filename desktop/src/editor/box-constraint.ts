import type { Point } from "../core/contracts/telestration-engine";

/** Equal pixel dimensions, not equal normalized coordinates. Keep the drag anchor. */
export function squareEndpoint(start: Point, end: Point, width: number, height: number): Point {
  if (!(width > 0 && height > 0)) return end;
  const dx = end.x - start.x, dy = end.y - start.y;
  const sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
  const wanted = Math.max(Math.abs(dx) * width, Math.abs(dy) * height);
  const availableX = (sx > 0 ? 1 - start.x : start.x) * width;
  const availableY = (sy > 0 ? 1 - start.y : start.y) * height;
  const size = Math.max(0, Math.min(wanted, availableX, availableY));
  return { x: start.x + sx * size / width, y: start.y + sy * size / height };
}