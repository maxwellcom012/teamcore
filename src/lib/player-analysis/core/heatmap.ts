// Player Analysis — spatial density (heatmap) engine. Pure, no React, no DOM.
//
// Reusable by design: it only takes oriented AnalysisEvent rows (the exact
// same filtered scope the tables, radar and event maps consume) and returns a
// smoothed density field. Player comparison, match comparison and team
// analysis can later feed it any event list without changes here.
//
// Methodology: kernel density estimation on a 1 m pitch grid, smoothed with a
// separable Gaussian kernel. No square-bin rendering, no invented positions.

import { isShotAttempt } from "@/lib/matches/outcome-classification";
import { canonicalId } from "./metrics";
import { isPassEvent } from "./event-maps";
import type { AnalysisEvent } from "./types";

export type HeatmapCategory = "all" | "passing" | "defensive" | "attacking";
export type HeatmapHalf = "all" | "first_half" | "second_half";
/** Absolute = actions per match density. Relative = share of own activity. */
export type HeatmapMode = "absolute" | "relative";

export const HEATMAP_CATEGORIES: ReadonlyArray<{ id: HeatmapCategory; label: string }> = [
  { id: "all", label: "All Touches" },
  { id: "passing", label: "Passing Actions" },
  { id: "defensive", label: "Defensive Actions" },
  { id: "attacking", label: "Attacking Actions" },
];

const DEFENSIVE_TYPES = new Set([
  "tackle",
  "interception",
  "clearance",
  "block",
  "duel",
  "aerial_duel",
  "turnover_won",
  "recovery",
]);

const ATTACKING_TYPES = new Set(["dribble", "carry", "take_on", "cross", "assist"]);

function inCategory(e: AnalysisEvent, category: HeatmapCategory): boolean {
  switch (category) {
    case "passing":
      return isPassEvent(e);
    case "defensive":
      return DEFENSIVE_TYPES.has(e.event_type);
    case "attacking":
      return ATTACKING_TYPES.has(e.event_type) || isShotAttempt(e);
    default:
      return true;
  }
}

/** One touch location contributing to the density field. */
export interface HeatmapPoint {
  /** Canonical event id — the id used for video clip resolution. */
  id: string;
  event: AnalysisEvent;
  /** 0–100 oriented pitch coordinates (our team attacks right). */
  x: number;
  y: number;
}

/**
 * Canonical, de-duplicated touch points for one category + half.
 * Pass-family attribute rows fold onto their canonical action exactly like the
 * metric engine, so nothing is counted twice.
 */
export function selectHeatmapPoints(
  events: readonly AnalysisEvent[],
  category: HeatmapCategory,
  half: HeatmapHalf,
): HeatmapPoint[] {
  const seen = new Map<string, HeatmapPoint>();
  for (const e of events) {
    if (half !== "all" && e.period !== half) continue;
    if (!inCategory(e, category)) continue;
    if (e.x_start == null || e.y_start == null) continue;
    const key = canonicalId(e);
    if (seen.has(key)) continue;
    seen.set(key, { id: e.id, event: e, x: e.x_start, y: e.y_start });
  }
  return [...seen.values()];
}

export interface DensityFieldOptions {
  /** Grid resolution in cells (default 1 m cells on a 105×68 pitch). */
  cols?: number;
  rows?: number;
  /** Kernel bandwidth in metres. */
  bandwidthM?: number;
  /** Matches in scope — used by absolute mode so more matches ≠ hotter map. */
  matchCount?: number;
  mode?: HeatmapMode;
}

export interface DensityField {
  cols: number;
  rows: number;
  /** Smoothed density, per match when mode = absolute. */
  raw: Float32Array;
  /** 0–1 values ready for a colour ramp. */
  values: Float32Array;
  /** Peak of `raw`. */
  peak: number;
  /** Number of contributing points. */
  total: number;
  mode: HeatmapMode;
  matchCount: number;
}

/**
 * Reference peak density (smoothed actions per match per cell) that maps to the
 * hottest colour in absolute mode. Derived from typical single-match player
 * touch volumes, so two players — or two scopes — stay comparable.
 */
export const ABSOLUTE_REFERENCE_PEAK = 1.15;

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
  // horizontal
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
  // vertical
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

/** Kernel density estimation over the pitch. Deterministic and side-effect free. */
export function computeDensityField(
  points: readonly HeatmapPoint[],
  opts: DensityFieldOptions = {},
): DensityField {
  const cols = opts.cols ?? 105;
  const rows = opts.rows ?? 68;
  const bandwidthM = opts.bandwidthM ?? 5.5;
  const mode = opts.mode ?? "relative";
  const matchCount = Math.max(1, opts.matchCount ?? 1);

  const grid = new Float32Array(cols * rows);
  for (const p of points) {
    const gx = Math.min(cols - 1, Math.max(0, Math.floor((p.x / 100) * cols)));
    const gy = Math.min(rows - 1, Math.max(0, Math.floor((p.y / 100) * rows)));
    grid[gy * cols + gx]! += 1;
  }

  // Bandwidth in metres → cells (grid spans 105 m × 68 m).
  const sigmaX = (bandwidthM / 105) * cols;
  const sigmaY = (bandwidthM / 68) * rows;
  if (points.length > 0) blurSeparable(grid, cols, rows, (sigmaX + sigmaY) / 2);

  const raw = new Float32Array(grid.length);
  const divisor = mode === "absolute" ? matchCount : 1;
  let peak = 0;
  for (let i = 0; i < grid.length; i++) {
    const v = grid[i]! / divisor;
    raw[i] = v;
    if (v > peak) peak = v;
  }

  const scale =
    mode === "absolute" ? ABSOLUTE_REFERENCE_PEAK : peak > 0 ? peak : 1;
  const values = new Float32Array(grid.length);
  for (let i = 0; i < raw.length; i++) {
    values[i] = Math.min(1, raw[i]! / scale);
  }

  return { cols, rows, raw, values, peak, total: points.length, mode, matchCount };
}

/** Distinct matches represented by a point set — the absolute-mode divisor. */
export function matchCountOf(points: readonly HeatmapPoint[]): number {
  const s = new Set<string>();
  for (const p of points) s.add(p.event.match_id);
  return s.size;
}

/** Points within `radiusM` of a pitch location — used by hover and click. */
export function pointsNear(
  points: readonly HeatmapPoint[],
  x: number,
  y: number,
  radiusM = 8,
): HeatmapPoint[] {
  const rx = (radiusM / 105) * 100;
  const ry = (radiusM / 68) * 100;
  return points.filter((p) => {
    const dx = (p.x - x) / rx;
    const dy = (p.y - y) / ry;
    return dx * dx + dy * dy <= 1;
  });
}

/** Bilinear sample of a field at 0–100 pitch coordinates. */
export function sampleField(field: DensityField, x: number, y: number): number {
  const fx = Math.min(field.cols - 1, Math.max(0, (x / 100) * field.cols - 0.5));
  const fy = Math.min(field.rows - 1, Math.max(0, (y / 100) * field.rows - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(field.cols - 1, x0 + 1);
  const y1 = Math.min(field.rows - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const v00 = field.values[y0 * field.cols + x0]!;
  const v10 = field.values[y0 * field.cols + x1]!;
  const v01 = field.values[y1 * field.cols + x0]!;
  const v11 = field.values[y1 * field.cols + x1]!;
  return (
    v00 * (1 - tx) * (1 - ty) + v10 * tx * (1 - ty) + v01 * (1 - tx) * ty + v11 * tx * ty
  );
}
