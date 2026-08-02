// Heatmap layer — density of event locations rendered as a smoothed grid.
// Presentation only: it bins the already-filtered events handed down by the
// engine, so match / half / interval / player heatmaps all come for free
// from the shared filter bar with zero extra architecture.

import { useId, useMemo } from "react";
import { useLayerContext } from "./layer-context";

const COLS = 42;
const ROWS = 28;
const SX = 1.5;

/** Cool → warm ramp used by professional analysis tools. */
const RAMP: ReadonlyArray<[number, string]> = [
  [0, "#0b2f6b"],
  [0.22, "#1d4ed8"],
  [0.42, "#0ea5e9"],
  [0.6, "#22c55e"],
  [0.75, "#eab308"],
  [0.88, "#f97316"],
  [1, "#ef4444"],
];

function rampColor(t: number): string {
  for (let i = RAMP.length - 1; i >= 0; i--) {
    if (t >= RAMP[i][0]) return RAMP[i][1];
  }
  return RAMP[0][1];
}

/** Gaussian splat radius in cells. */
const KERNEL = 2;

export function HeatmapLayer({
  anchor = "start",
  blur = 2.1,
  maxOpacity = 0.85,
}: {
  anchor?: "start" | "end";
  blur?: number;
  maxOpacity?: number;
}) {
  const { events } = useLayerContext();
  const filterId = useId().replace(/:/g, "");

  const cells = useMemo(() => {
    const grid = new Float32Array(COLS * ROWS);
    for (const e of events) {
      const rx = anchor === "start" ? e.x_start : e.x_end;
      const ry = anchor === "start" ? e.y_start : e.y_end;
      if (rx == null || ry == null) continue;
      const fx = (rx / 100) * COLS;
      const fy = (ry / 100) * ROWS;
      const cx = Math.min(COLS - 1, Math.max(0, Math.floor(fx)));
      const cy = Math.min(ROWS - 1, Math.max(0, Math.floor(fy)));
      for (let dx = -KERNEL; dx <= KERNEL; dx++) {
        for (let dy = -KERNEL; dy <= KERNEL; dy++) {
          const gx = cx + dx;
          const gy = cy + dy;
          if (gx < 0 || gy < 0 || gx >= COLS || gy >= ROWS) continue;
          // Gaussian falloff — smooth blobs instead of blocky 3x3 squares.
          const d2 = dx * dx + dy * dy;
          grid[gy * COLS + gx] += Math.exp(-d2 / 2.6);
        }
      }
    }
    let peak = 0;
    for (let i = 0; i < grid.length; i++) if (grid[i] > peak) peak = grid[i];
    if (peak === 0) return [];
    const w = (100 / COLS) * SX;
    const h = 100 / ROWS;
    const out: Array<{ x: number; y: number; t: number; w: number; h: number }> = [];
    for (let gy = 0; gy < ROWS; gy++) {
      for (let gx = 0; gx < COLS; gx++) {
        const v = grid[gy * COLS + gx];
        if (v <= 0.001) continue;
        out.push({ x: gx * w, y: gy * h, t: Math.sqrt(v / peak), w, h });
      }
    }
    return out;
  }, [events, anchor]);

  if (!cells.length) return null;

  return (
    <g>
      <defs>
        <filter id={`heat-${filterId}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={blur} />
        </filter>
      </defs>
      <g filter={`url(#heat-${filterId})`} style={{ mixBlendMode: "screen" }}>
        {cells.map((c, i) => (
          <rect
            key={i}
            x={c.x}
            y={c.y}
            width={c.w * 1.05}
            height={c.h * 1.05}
            fill={rampColor(c.t)}
            opacity={Math.max(0.05, c.t * maxOpacity)}
          />
        ))}
      </g>
    </g>
  );
}

/** Shared ramp stops so legends can render the exact same gradient. */
export const HEAT_RAMP_CSS = RAMP.map(([stop, color]) => `${color} ${Math.round(stop * 100)}%`).join(
  ", ",
);
