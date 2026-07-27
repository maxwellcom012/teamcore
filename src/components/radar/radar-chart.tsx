// Stateless N-series radar renderer.
//
// Consumes a fully-projected RadarInput and a set of visible axis ids
// plus a display mode. Performs NO statistic calculations — only the
// presentational normalization from `radarAxisMax` + `radarNormalize`.

import { radarAxisMax, radarNormalize, type RadarInput } from "@/lib/radar";
import { seriesColor } from "./colors";

export interface RadarChartProps {
  input: RadarInput;
  /** Ordered axis ids currently visible. */
  axisIds: string[];
  mode: "raw" | "per";
  size?: number;
}

const RINGS = 4;
const PADDING = 96;
const LABEL_OFFSET = 20;
const LABEL_CHAR_WIDTH = 6.2; // approx px per char at 11px font

function wrapLabel(text: string, maxChars = 12): string[] {
  if (text.length <= maxChars) return [text];
  const words = text.split(/\s+/);
  if (words.length === 1) return [text];
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if (!current) current = w;
    else if ((current + " " + w).length <= maxChars) current += " " + w;
    else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function polar(cx: number, cy: number, r: number, angle: number) {
  return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
}

export function RadarChart({ input, axisIds, mode, size = 420 }: RadarChartProps) {
  if (axisIds.length < 3) {
    return (
      <p className="text-sm text-muted-foreground">
        Select at least 3 statistics to render the radar.
      </p>
    );
  }

  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - PADDING;
  const step = (Math.PI * 2) / axisIds.length;
  const startAngle = -Math.PI / 2;

  // Per-axis max across every series (visual scaling only).
  const axisMax: number[] = axisIds.map((id) => radarAxisMax(input, id, mode));

  // When a stat has no per-90 value (e.g. Participation counts), fall back
  // to raw in "per" mode so the polygon still renders instead of drawing
  // nothing. Axis scaling below uses the same fallback for consistency.
  const pick = (v: { raw: number | null; per: number | null } | undefined) => {
    if (!v) return null;
    if (mode === "raw") return v.raw;
    return v.per ?? v.raw;
  };

  const seriesPath = (seriesIdx: number): string => {
    const s = input.series[seriesIdx];
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < axisIds.length; i++) {
      const id = axisIds[i];
      const raw = pick(s.values[id]);
      const n = radarNormalize(raw, axisMax[i]);
      if (n == null) continue;
      pts.push(polar(cx, cy, n * radius, startAngle + step * i));
    }
    if (pts.length < 2) return "";
    return (
      pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ") +
      " Z"
    );
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width="100%"
        style={{ maxWidth: size, overflow: "visible" }}
        role="img"
        aria-label="Radar comparison chart"
      >
        {/* Rings */}
        {Array.from({ length: RINGS }).map((_, ringIdx) => {
          const r = (radius * (ringIdx + 1)) / RINGS;
          const ringPts = axisIds.map((_, i) =>
            polar(cx, cy, r, startAngle + step * i),
          );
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
        {axisIds.map((id, i) => {
          const angle = startAngle + step * i;
          const outer = polar(cx, cy, radius, angle);
          const labelPt = polar(cx, cy, radius + LABEL_OFFSET, angle);
          const stat = input.stats.find((s) => s.id === id);
          const dx = labelPt.x - cx;
          const dy = labelPt.y - cy;
          const anchor: "start" | "middle" | "end" =
            Math.abs(dx) < 14 ? "middle" : dx > 0 ? "start" : "end";
          const baseline: "auto" | "middle" | "hanging" =
            Math.abs(dy) < 14 ? "middle" : dy > 0 ? "hanging" : "auto";
          const lines = wrapLabel(stat?.label ?? id, 14);
          const lineHeight = 12;
          // Vertically center a multi-line label around its anchor point.
          const yOffset =
            baseline === "hanging"
              ? 0
              : baseline === "auto"
              ? -(lines.length - 1) * lineHeight
              : -((lines.length - 1) * lineHeight) / 2;
          return (
            <g key={`axis-${id}`}>
              <line
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke="hsl(var(--border))"
                strokeOpacity={0.6}
              />
              <text
                x={labelPt.x}
                y={labelPt.y + yOffset}
                textAnchor={anchor}
                dominantBaseline={baseline}
                className="fill-muted-foreground"
                fontSize={11}
              >
                {lines.map((ln, li) => (
                  <tspan
                    key={li}
                    x={labelPt.x}
                    dy={li === 0 ? 0 : lineHeight}
                  >
                    {ln}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}

        {/* Series polygons */}
        {input.series.map((s, idx) => {
          const d = seriesPath(idx);
          if (!d) return null;
          const color = seriesColor(s.id);
          return (
            <path
              key={s.id}
              d={d}
              fill={color}
              fillOpacity={0.18}
              stroke={color}
              strokeWidth={1.75}
            />
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {input.series.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-4 rounded-sm"
              style={{ background: seriesColor(s.id) }}
            />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}
