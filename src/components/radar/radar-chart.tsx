// Stateless N-series radar renderer — Option A visuals.
//
// Enhancements over the plain polygon radar:
//   • Per-series linear gradient fill for a modern look.
//   • Vertex dots on every drawn point (with hover tooltip).
//   • Category-tinted wedges behind the axes so the reader sees which
//     block of stats belongs to attacking / creation / defensive / etc.
//
// Consumes a fully-projected RadarInput and a set of visible axis ids
// plus a display mode. Performs NO statistic calculations — only the
// presentational normalization from `radarAxisMax` + `radarNormalize`.

import { useState } from "react";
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

// Category → CSS var. Kept in sync with tokens defined in src/styles.css.
const CATEGORY_COLOR: Record<string, string> = {
  attacking: "var(--cat-attacking)",
  creation: "var(--cat-creation)",
  defensive: "var(--cat-defensive)",
  goalkeeping: "var(--cat-goalkeeping)",
  participation: "var(--cat-participation)",
  other: "var(--cat-other)",
};

function categoryColor(cat: string | undefined): string {
  return CATEGORY_COLOR[cat ?? "other"] ?? CATEGORY_COLOR.other;
}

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

interface HoverInfo {
  x: number;
  y: number;
  seriesLabel: string;
  axisLabel: string;
  value: string;
}

export function RadarChart({ input, axisIds, mode, size = 420 }: RadarChartProps) {
  const [hover, setHover] = useState<HoverInfo | null>(null);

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
  const halfStep = step / 2;
  const startAngle = -Math.PI / 2;

  // Per-axis max across every series (visual scaling only).
  const axisMax: number[] = axisIds.map((id) => radarAxisMax(input, id, mode));

  // Fallback for stats without a per-90 value.
  const pick = (v: { raw: number | null; per: number | null } | undefined) => {
    if (!v) return null;
    if (mode === "raw") return v.raw;
    return v.per ?? v.raw;
  };

  // Build contiguous same-category groups for background wedges.
  type Wedge = { from: number; to: number; category: string };
  const wedges: Wedge[] = [];
  {
    const stats = axisIds.map((id) => input.stats.find((s) => s.id === id));
    let start = 0;
    for (let i = 1; i <= axisIds.length; i++) {
      const prev = stats[start]?.category ?? "other";
      const cur = stats[i]?.category ?? "other";
      if (i === axisIds.length || cur !== prev) {
        wedges.push({ from: start, to: i - 1, category: prev });
        start = i;
      }
    }
  }

  const sectorPath = (from: number, to: number, r: number): string => {
    const a1 = startAngle + step * from - halfStep;
    const a2 = startAngle + step * to + halfStep;
    const p1 = polar(cx, cy, r, a1);
    const p2 = polar(cx, cy, r, a2);
    const large = a2 - a1 > Math.PI ? 1 : 0;
    return `M${cx},${cy} L${p1.x.toFixed(2)},${p1.y.toFixed(2)} A${r},${r} 0 ${large},1 ${p2.x.toFixed(2)},${p2.y.toFixed(2)} Z`;
  };

  interface SeriesPoint {
    x: number;
    y: number;
    axisIdx: number;
    axisLabel: string;
    display: string;
  }

  const seriesPoints = (seriesIdx: number): SeriesPoint[] => {
    const s = input.series[seriesIdx];
    const pts: SeriesPoint[] = [];
    for (let i = 0; i < axisIds.length; i++) {
      const id = axisIds[i];
      const raw = pick(s.values[id]);
      const n = radarNormalize(raw, axisMax[i]);
      if (n == null) continue;
      const p = polar(cx, cy, n * radius, startAngle + step * i);
      const stat = input.stats.find((st) => st.id === id);
      pts.push({
        x: p.x,
        y: p.y,
        axisIdx: i,
        axisLabel: stat?.label ?? id,
        display:
          raw == null
            ? "—"
            : Number.isInteger(raw)
            ? String(raw)
            : raw.toFixed(2),
      });
    }
    return pts;
  };

  const seriesPath = (pts: SeriesPoint[]): string => {
    if (pts.length < 2) return "";
    return (
      pts
        .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`)
        .join(" ") + " Z"
    );
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-full" style={{ maxWidth: size }}>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width="100%"
        style={{ overflow: "visible" }}
        role="img"
        aria-label="Radar comparison chart"
      >
        <defs>
          {input.series.map((s) => {
            const color = seriesColor(s.id);
            return (
              <linearGradient
                key={`grad-${s.id}`}
                id={`radar-grad-${s.id}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor={color} stopOpacity={0.42} />
                <stop offset="100%" stopColor={color} stopOpacity={0.12} />
              </linearGradient>
            );
          })}
        </defs>

        {/* Category wedges (soft background per category block) */}
        {wedges.map((w, i) => (
          <path
            key={`wedge-${i}`}
            d={sectorPath(w.from, w.to, radius)}
            fill={categoryColor(w.category)}
            fillOpacity={0.07}
            stroke="none"
          />
        ))}

        {/* Rings */}
        {Array.from({ length: RINGS }).map((_, ringIdx) => {
          const r = (radius * (ringIdx + 1)) / RINGS;
          const ringPts = axisIds.map((_id, i) =>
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
                fill={categoryColor(stat?.category)}
                fillOpacity={0.9}
                fontSize={11}
                fontWeight={500}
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

        {/* Series polygons + dots */}
        {input.series.map((s, idx) => {
          const pts = seriesPoints(idx);
          const d = seriesPath(pts);
          if (!d) return null;
          const color = seriesColor(s.id);
          return (
            <g key={s.id}>
              <path
                d={d}
                fill={`url(#radar-grad-${s.id})`}
                stroke={color}
                strokeWidth={1.75}
                strokeLinejoin="round"
              />
              {pts.map((p, i) => (
                <circle
                  key={`${s.id}-dot-${i}`}
                  cx={p.x}
                  cy={p.y}
                  r={3.5}
                  fill={color}
                  stroke="hsl(var(--background))"
                  strokeWidth={1.5}
                  onMouseEnter={() =>
                    setHover({
                      x: p.x,
                      y: p.y,
                      seriesLabel: s.label,
                      axisLabel: p.axisLabel,
                      value: p.display,
                    })
                  }
                  onMouseLeave={() => setHover(null)}
                  style={{ cursor: "pointer" }}
                />
              ))}
            </g>
          );
        })}

        {hover ? (
          <g pointerEvents="none">
            <rect
              x={hover.x + 8}
              y={hover.y - 34}
              width={Math.max(120, hover.axisLabel.length * 6.5 + 40)}
              height={30}
              rx={4}
              fill="hsl(var(--popover))"
              stroke="hsl(var(--border))"
            />
            <text
              x={hover.x + 14}
              y={hover.y - 20}
              fontSize={10}
              fill="hsl(var(--muted-foreground))"
            >
              {hover.seriesLabel} · {hover.axisLabel}
            </text>
            <text
              x={hover.x + 14}
              y={hover.y - 8}
              fontSize={11}
              fontWeight={600}
              fill="hsl(var(--popover-foreground))"
            >
              {hover.value}
            </text>
          </g>
        ) : null}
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
