// Kernel density estimation for match maps — presentation only.
//
// Same methodology as the Player Analysis heatmap engine (a 1 m grid smoothed
// with a separable Gaussian kernel), but it consumes the plain OverlayEvent
// rows the maps engine already filters and orients. It never aggregates
// statistics, invents coordinates or changes tagged data: it only turns the
// touch points the map already draws into a smooth density field.

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import { touchPoint } from "./pitch-geometry";

/** Below this many touches a density map is not trustworthy — say so. */
export const MIN_CONFIDENT_SAMPLE = 25;

export type DensityAnchor = "start" | "touch";

export interface DensityPoint {
  id: string;
  /** 0–100 oriented pitch coordinates (we always attack right). */
  x: number;
  y: number;
}

/** Touch points for the already-filtered events, skipping rows without coords. */
export function densityPoints(
  events: readonly OverlayEvent[],
  anchor: DensityAnchor = "start",
): DensityPoint[] {
  const out: DensityPoint[] = [];
  for (const e of events) {
    const p = anchor === "touch" ? touchPoint(e) : e.x_start != null && e.y_start != null ? { x: e.x_start, y: e.y_start } : null;
    if (!p) continue;
    out.push({ id: e.id, x: p.x, y: p.y });
  }
  return out;
}

export interface DensityField {
  cols: number;
  rows: number;
  /** 0–1 values ready for a colour ramp. */
  values: Float32Array;
  /** Number of contributing points. */
  total: number;
}

function gaussianKernel(sigma: number): Float32Array {
  const radius = Math.max(1, Math.ceil(sigma * 3));
  const k = new Float32Array(radius * 2 + 1);
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    k[i + radius] = v;
    sum += v;
  }
  for (let i = 0; i < k.length; i++) k[i]! /= sum;
  return k;
}

function blurSeparable(grid: Float32Array, cols: number, rows: number, sigma: number) {
  const k = gaussianKernel(sigma);
  const r = (k.length - 1) / 2;
  const tmp = new Float32Array(grid.length);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let acc = 0;
      for (let i = -r; i <= r; i++) {
        const sx = Math.min(cols - 1, Math.max(0, x + i));
        acc += grid[y * cols + sx]! * k[i + r]!;
      }
      tmp[y * cols + x] = acc;
    }
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let acc = 0;
      for (let i = -r; i <= r; i++) {
        const sy = Math.min(rows - 1, Math.max(0, y + i));
        acc += tmp[sy * cols + x]! * k[i + r]!;
      }
      grid[y * cols + x] = acc;
    }
  }
}

/**
 * KDE over the pitch. `bandwidthM` is the kernel width in metres on a
 * 105 x 68 m pitch. Deterministic and side-effect free.
 */
export function computeDensityField(
  points: readonly DensityPoint[],
  opts: { cols?: number; rows?: number; bandwidthM?: number } = {},
): DensityField {
  const cols = opts.cols ?? 105;
  const rows = opts.rows ?? 68;
  const bandwidthM = opts.bandwidthM ?? 6;

  const grid = new Float32Array(cols * rows);
  for (const p of points) {
    const gx = Math.min(cols - 1, Math.max(0, Math.floor((p.x / 100) * cols)));
    const gy = Math.min(rows - 1, Math.max(0, Math.floor((p.y / 100) * rows)));
    grid[gy * cols + gx]! += 1;
  }

  if (points.length > 0) {
    const sigmaX = (bandwidthM / 105) * cols;
    const sigmaY = (bandwidthM / 68) * rows;
    blurSeparable(grid, cols, rows, (sigmaX + sigmaY) / 2);
  }

  let peak = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i]! > peak) peak = grid[i]!;
  const values = new Float32Array(grid.length);
  if (peak > 0) {
    for (let i = 0; i < grid.length; i++) values[i] = grid[i]! / peak;
  }

  return { cols, rows, values, total: points.length };
}
