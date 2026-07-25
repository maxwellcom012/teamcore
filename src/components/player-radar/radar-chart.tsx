// Phase 15F — Radar UI
//
// Stateless renderer for a RadarDataset produced by the Radar Data Engine.
// Consumes ONLY the RadarDataset — no calculations, no normalization,
// no AI, no business logic. The only math performed here is presentational
// geometry (angles and radii for laying out axes on the page).
//
// If the caller wants normalized scales, that must be handled upstream;
// this component simply maps each raw value against the maximum currently
// present in the dataset for visual layout.

import type { RadarDataset } from "@/lib/player-radar";

export interface RadarChartProps {
  data: RadarDataset;
  aLabel?: string;
  bLabel?: string;
  size?: number;
}

const RINGS = 4;
const PADDING = 32;

function polar(cx: number, cy: number, r: number, angle: number) {
  return {
    x: cx + r * Math.cos(angle),
    y: cy + r * Math.sin(angle),
  };
}

export function RadarChart({
  data,
  aLabel = "Player A",
  bLabel = "Player B",
  size = 360,
}: RadarChartProps) {
  if (data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No radar data available.
      </p>
    );
  }

  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - PADDING;

  // Presentational reference: largest raw value across both series, used
  // only for visual layout. This is NOT a statistical normalization.
  let ref = 0;
  for (const d of data) {
    if (d.playerA != null && d.playerA > ref) ref = d.playerA;
    if (d.playerB != null && d.playerB > ref) ref = d.playerB;
  }
  if (ref <= 0) ref = 1;

  const step = (Math.PI * 2) / data.length;
  const startAngle = -Math.PI / 2;

  const axisPoints = data.map((_, i) => polar(cx, cy, radius, startAngle + step * i));

  const seriesPoints = (key: "playerA" | "playerB") =>
    data
      .map((d, i) => {
        const v = d[key];
        if (v == null) return null;
        const r = (Math.max(0, v) / ref) * radius;
        return polar(cx, cy, r, startAngle + step * i);
      })
      .filter((p): p is { x: number; y: number } => p !== null);

  const pathFor = (pts: Array<{ x: number; y: number }>) =>
    pts.length === 0
      ? ""
      : pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ") + " Z";

  const ptsA = seriesPoints("playerA");
  const ptsB = seriesPoints("playerB");

  return (
    <div className="flex flex-col items-center gap-3">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        role="img"
        aria-label="Radar comparison chart"
      >
        {/* Rings */}
        {Array.from({ length: RINGS }).map((_, ringIdx) => {
          const r = (radius * (ringIdx + 1)) / RINGS;
          const ringPts = data.map((_, i) => polar(cx, cy, r, startAngle + step * i));
          return (
            <polygon
              key={`ring-${ringIdx}`}
              points={ringPts.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="none"
              stroke="hsl(var(--border))"
              strokeOpacity={0.5}
            />
          );
        })}

        {/* Axes + labels */}
        {axisPoints.map((p, i) => (
          <g key={`axis-${i}`}>
            <line
              x1={cx}
              y1={cy}
              x2={p.x}
              y2={p.y}
              stroke="hsl(var(--border))"
              strokeOpacity={0.6}
            />
            <text
              x={p.x}
              y={p.y}
              dx={p.x >= cx ? 4 : -4}
              dy={p.y >= cy ? 12 : -4}
              textAnchor={p.x >= cx ? "start" : "end"}
              className="fill-muted-foreground"
              fontSize={10}
            >
              {data[i].label}
            </text>
          </g>
        ))}

        {/* Series A */}
        {ptsA.length > 0 && (
          <path
            d={pathFor(ptsA)}
            fill="hsl(var(--primary))"
            fillOpacity={0.25}
            stroke="hsl(var(--primary))"
            strokeWidth={1.5}
          />
        )}
        {/* Series B */}
        {ptsB.length > 0 && (
          <path
            d={pathFor(ptsB)}
            fill="hsl(var(--accent-foreground))"
            fillOpacity={0.2}
            stroke="hsl(var(--accent-foreground))"
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
        )}
      </svg>

      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-4 rounded-sm"
            style={{ background: "hsl(var(--primary))" }}
          />
          {aLabel}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2 w-4 rounded-sm border border-dashed"
            style={{ borderColor: "hsl(var(--accent-foreground))" }}
          />
          {bLabel}
        </span>
      </div>
    </div>
  );
}
