// Fixed-scale radar for the Player Analysis system.
//
// Every axis is a NORMALIZED 0–100 score produced by the analysis engine's
// deterministic normalizer, so the grid is a fixed 0/25/50/75/100 scale and
// axes are directly comparable. Raw values live in the statistics tables and
// only appear in the hover tooltip for reference.

import { useState } from "react";
import type { RadarScore } from "@/lib/player-analysis";
import { seriesColor } from "@/components/radar/colors";
import { fmt } from "./metric-format";

export interface RadarSeriesInput {
  id: string;
  label: string;
  scores: RadarScore[];
}

export interface AnalysisRadarProps {
  series: RadarSeriesInput[];
  size?: number;
  /** Compact mode drops the tooltip + shrinks labels (used inside cards). */
  compact?: boolean;
}

const RINGS = [25, 50, 75, 100];

function polar(cx: number, cy: number, r: number, angle: number) {
  return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
}

function wrap(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= maxChars) cur += " " + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function AnalysisRadar({ series, size = 380, compact = false }: AnalysisRadarProps) {
  const [hover, setHover] = useState<{ x: number; y: number; text: string } | null>(null);

  const axes = series[0]?.scores ?? [];
  if (axes.length < 3) {
    return (
      <p className="text-sm text-muted-foreground">
        Not enough radar dimensions for this position template.
      </p>
    );
  }

  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - (compact ? 52 : 74);
  const step = (Math.PI * 2) / axes.length;
  const start = -Math.PI / 2;
  const labelFont = compact ? 8.5 : 10.5;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${size} ${size}`} className="h-auto w-full" role="img">
        {/* rings */}
        {RINGS.map((r) => (
          <circle
            key={r}
            cx={cx}
            cy={cy}
            r={(radius * r) / 100}
            fill="none"
            stroke="hsl(var(--border))"
            strokeOpacity={r === 100 ? 0.9 : 0.45}
            strokeDasharray={r === 100 ? undefined : "3 3"}
          />
        ))}

        {/* axes + labels */}
        {axes.map((a, i) => {
          const angle = start + i * step;
          const end = polar(cx, cy, radius, angle);
          const lp = polar(cx, cy, radius + (compact ? 14 : 20), angle);
          const anchor =
            Math.abs(Math.cos(angle)) < 0.25 ? "middle" : Math.cos(angle) > 0 ? "start" : "end";
          const lines = wrap(a.label, compact ? 11 : 14);
          return (
            <g key={a.metricId}>
              <line
                x1={cx}
                y1={cy}
                x2={end.x}
                y2={end.y}
                stroke="hsl(var(--border))"
                strokeOpacity={0.5}
              />
              <text
                x={lp.x}
                y={lp.y - (lines.length - 1) * (labelFont * 0.5)}
                textAnchor={anchor}
                fontSize={labelFont}
                fill="hsl(var(--muted-foreground))"
              >
                {lines.map((l, li) => (
                  <tspan key={l + li} x={lp.x} dy={li === 0 ? 0 : labelFont + 1}>
                    {l}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}

        {/* series */}
        {series.map((s) => {
          const color = seriesColor(s.id);
          const points = s.scores.map((sc, i) => {
            const angle = start + i * step;
            const value = sc.score ?? 0;
            return polar(cx, cy, (radius * value) / 100, angle);
          });
          const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ") + " Z";
          return (
            <g key={s.id}>
              <path d={d} fill={color} fillOpacity={series.length > 1 ? 0.14 : 0.22} stroke={color} strokeWidth={2} />
              {points.map((p, i) => {
                const sc = s.scores[i]!;
                return (
                  <circle
                    key={sc.metricId}
                    cx={p.x}
                    cy={p.y}
                    r={compact ? 2.2 : 3.2}
                    fill={color}
                    onMouseEnter={
                      compact
                        ? undefined
                        : () =>
                            setHover({
                              x: p.x,
                              y: p.y,
                              text: `${s.label} · ${sc.label}: ${fmt(sc.score, 0)} / 100 (${
                                sc.value == null ? "no data" : fmt(sc.value, 2) + (sc.unit ?? "")
                              })`,
                            })
                    }
                    onMouseLeave={compact ? undefined : () => setHover(null)}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>

      {hover && (
        <div
          className="pointer-events-none absolute z-10 max-w-[240px] rounded-md border bg-popover px-2 py-1 text-[11px] text-popover-foreground shadow-md"
          style={{ left: `${(hover.x / size) * 100}%`, top: `${(hover.y / size) * 100}%` }}
        >
          {hover.text}
        </div>
      )}

      {series.length > 1 && (
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          {series.map((s) => (
            <span key={s.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ background: seriesColor(s.id) }}
              />
              {s.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
