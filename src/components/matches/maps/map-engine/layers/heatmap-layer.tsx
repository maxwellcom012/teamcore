// Heatmap layer — density of event locations rendered as a blurred grid.
// Presentation only: it bins the already-filtered events handed down by the
// engine, so match / half / interval / player heatmaps all come for free
// from the shared filter bar with zero extra architecture.

import { useId, useMemo } from "react";
import { useLayerContext } from "./layer-context";

const COLS = 30;
const ROWS = 20;
const SX = 1.5;

/** Cool → warm ramp used by professional analysis tools. */
const RAMP = ["#1d4ed8", "#0ea5e9", "#22c55e", "#eab308", "#f97316", "#ef4444"];

function rampColor(t: number): string {
  const i = Math.min(RAMP.length - 1, Math.max(0, Math.round(t * (RAMP.length - 1))));
  return RAMP[i];
}

export function HeatmapLayer({
  anchor = "start",
  blur = 2.4,
  maxOpacity = 0.8,
}: {
  anchor?: "start" | "end";
  blur?: number;
  maxOpacity?: number;
}) {
  const { events } = useLayerContext();
  const filterId = useId().replace(/:/g, "");

  const cells = useMemo(() => {
    const grid = new Float32Array(COLS * ROWS);
    let peak = 0;
    for (const e of events) {
      const rx = anchor === "start" ? e.x_start : e.x_end;
      const ry = anchor === "start" ? e.y_start : e.y_end;
      if (rx == null || ry == null) continue;
      const cx = Math.min(COLS - 1, Math.max(0, Math.floor((rx / 100) * COLS)));
      const cy = Math.min(ROWS - 1, Math.max(0, Math.floor((ry / 100) * ROWS)));
      // Soft 3x3 splat so single events still read as a warm blob.
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const gx = cx + dx;
          const gy = cy + dy;
          if (gx < 0 || gy < 0 || gx >= COLS || gy >= ROWS) continue;
          const w = dx === 0 && dy === 0 ? 1 : 0.45;
          const idx = gy * COLS + gx;
          grid[idx] += w;
          if (grid[idx] > peak) peak = grid[idx];
        }
      }
    }
    if (peak === 0) return [];
    const w = (100 / COLS) * SX;
    const h = 100 / ROWS;
    const out: Array<{ x: number; y: number; t: number }> = [];
    for (let gy = 0; gy < ROWS; gy++) {
      for (let gx = 0; gx < COLS; gx++) {
        const v = grid[gy * COLS + gx];
        if (v <= 0) continue;
        out.push({ x: gx * w, y: gy * h, t: v / peak });
      }
    }
    return out.map((c) => ({ ...c, w, h }));
  }, [events, anchor]);

  if (!cells.length) return null;

  return (
    <g>
      <defs>
        <filter id={`heat-${filterId}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={blur} />
        </filter>
      </defs>
      <g filter={`url(#heat-${filterId})`}>
        {cells.map((c, i) => (
          <rect
            key={i}
            x={c.x}
            y={c.y}
            width={c.w}
            height={c.h}
            fill={rampColor(c.t)}
            opacity={Math.max(0.06, c.t * maxOpacity)}
          />
        ))}
      </g>
    </g>
  );
}
