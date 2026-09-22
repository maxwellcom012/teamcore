import { fail, ok, StudioError, type Result } from "../../core/errors";
import type { ManualMaskEngine, PlayerInstanceMask } from "../../core/contracts";

function pointInPolygon(
  points: readonly { x: number; y: number }[],
  x: number,
  y: number,
): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const a = points[i]!;
    const b = points[j]!;
    const intersects =
      a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y || 1e-9) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

type AlphaBuffer = Uint8Array<ArrayBuffer>;

function boxBlur(
  alpha: AlphaBuffer,
  width: number,
  height: number,
  radius: number,
): AlphaBuffer {
  if (radius <= 0) return alpha;
  const out = new Uint8Array(alpha.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      let count = 0;
      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          sum += alpha[ny * width + nx]!;
          count += 1;
        }
      }
      out[y * width + x] = Math.round(sum / Math.max(1, count));
    }
  }
  return out;
}

let counter = 0;

/**
 * Mandatory manual fallback: the analyst outlines a player and gets a real
 * per-player mask with feathered edges. Always available, no model required.
 */
export const manualMaskEngine: ManualMaskEngine = {
  id: "manual-mask",
  fromPolygon(points, size, options = {}): Result<PlayerInstanceMask> {
    if (points.length < 3) {
      return fail(
        new StudioError(
          "segmentation",
          "Polygon needs 3 points",
          "Outline the player with at least three points.",
        ),
      );
    }
    const { width, height } = size;
    if (width <= 0 || height <= 0) {
      return fail(new StudioError("segmentation", "Bad mask size", "The frame size is invalid."));
    }

    const expand = options.expand ?? 0;
    const pixels = points.map((p) => ({ x: p.x * width, y: p.y * height }));
    const cx = pixels.reduce((s, p) => s + p.x, 0) / pixels.length;
    const cy = pixels.reduce((s, p) => s + p.y, 0) / pixels.length;
    const grown = pixels.map((p) => ({
      x: p.x + Math.sign(p.x - cx) * expand,
      y: p.y + Math.sign(p.y - cy) * expand,
    }));

    let alpha = new Uint8Array(width * height);
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (!pointInPolygon(grown, x + 0.5, y + 0.5)) continue;
        alpha[y * width + x] = 255;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
    alpha = boxBlur(alpha, width, height, Math.round(options.feather ?? 0));
    counter += 1;

    return ok({
      trackingId: `manual_${String(counter).padStart(2, "0")}`,
      confidence: 1,
      source: "manual",
      width,
      height,
      alpha,
      bbox: {
        x: Math.min(minX, maxX),
        y: Math.min(minY, maxY),
        width: Math.max(0, maxX - minX),
        height: Math.max(0, maxY - minY),
      },
    });
  },
};
