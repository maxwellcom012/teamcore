// Fixed-scale radar for the Player Analysis system.
//
// Every axis is a NORMALIZED 0–100 score produced by the analysis engine's
// deterministic normalizer, so the grid is a fixed 0/25/50/75/100 scale and
// axes are directly comparable. Raw values live in the statistics tables and
// only appear in the hover tooltip for reference.

import { useState } from "react";
import type { RadarScore } from "@/lib/player-analysis";
import { seriesColors } from "@/components/radar/colors";
import { fmt } from "./metric-format";

export interface RadarSeriesInput {
  id: string;
  label: string;
  scores: RadarScore[];
  /** Explicit colour, used when the caller shares one palette across charts. */
  color?: string;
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
  // Only very long single words are hard-broken; normal labels like
  // "Interceptions" stay intact and fit inside the chart gutter.
  const words = text.split(/\s+/).flatMap((w) => {
    if (w.length <= Math.max(maxChars, 15)) return [w];
    const parts: string[] = [];
    for (let i = 0; i < w.length; i += maxChars) parts.push(w.slice(i, i + maxChars));
    return parts;
  });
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


/** Tooltip body: explicit Actual, Per 90 and Radar Score lines. */
function tooltipLines(seriesLabel: string, sc: RadarScore): string[] {
  const unit = sc.unit ?? "";
  const lines = [`${seriesLabel} · ${sc.label}`];
  if (sc.kind === "count") {
    lines.push(`Actual (total): ${fmt(sc.raw, 0)}`);
    lines.push(`Per 90: ${fmt(sc.per90, 2)}`);
  } else {
    lines.push(`Actual: ${sc.raw == null ? "—" : fmt(sc.raw, 1) + unit}`);
  }
  lines.push(`Radar score: ${sc.score == null ? "—" : `${fmt(sc.score, 0)} / 100`}`);
  if (sc.reliability === "unreliable") {
    lines.push("Not scored — outcome tagging incomplete for this event family");
  } else if (sc.reliability === "unavailable") {
    lines.push("No attempts recorded in this scope");
  } else if (sc.lowSample) {
    lines.push("Low sample — interpret with care");
  }
  return lines;
}

export function AnalysisRadar({ series, size = 380, compact = false }: AnalysisRadarProps) {
  const [hover, setHover] = useState<{ x: number; y: number; lines: string[] } | null>(null);


  const axes = series[0]?.scores ?? [];
  if (axes.length < 3) {
    return (
      <p className="text-sm text-muted-foreground">
        Not enough radar dimensions for this position template.
      </p>
    );
  }

  // One shared palette for this chart: every series gets a distinct colour.
  const palette = seriesColors(series.map((s) => s.id));

  const cx = size / 2;
  const cy = size / 2;
  // Wider gutter so wrapped axis labels never clip at small widths.
  const radius = size / 2 - (compact ? 60 : 94);
  const step = (Math.PI * 2) / axes.length;
  const start = -Math.PI / 2;
  const labelFont = compact ? 8.5 : 10.5;
  /** Keep side labels inside the viewBox on narrow layouts. */
  const clampX = (x: number) => Math.min(Math.max(x, 6), size - 6);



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
            stroke="var(--border)"
            strokeOpacity={r === 100 ? 0.9 : 0.45}
            strokeDasharray={r === 100 ? undefined : "3 3"}
          />
        ))}

        {/* axes + labels */}
        {axes.map((a, i) => {
          const angle = start + i * step;
          const end = polar(cx, cy, radius, angle);
          const lp = polar(cx, cy, radius + (compact ? 10 : 14), angle);
          const anchor =
            Math.abs(Math.cos(angle)) < 0.25 ? "middle" : Math.cos(angle) > 0 ? "start" : "end";
          const flagged =
            series.some(
              (s) =>
                s.scores[i]?.reliability === "unreliable" || s.scores[i]?.lowSample,
            ) && !compact;
          // Side labels get a tighter wrap so they stay inside the viewBox.
          const wrapAt = anchor === "middle" ? (compact ? 11 : 14) : compact ? 10 : 12;
          const lines = wrap(`${a.label}${flagged ? " *" : ""}`, wrapAt);


          return (
            <g key={a.metricId}>
              <line
                x1={cx}
                y1={cy}
                x2={end.x}
                y2={end.y}
                stroke="var(--border)"
                strokeOpacity={0.5}
              />
              <text
                x={clampX(lp.x)}
                y={lp.y - (lines.length - 1) * (labelFont * 0.5)}
                textAnchor={anchor}
                fontSize={labelFont}
                fill="var(--muted-foreground)"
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
          const color = s.color ?? palette[s.id]!;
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
                            setHover({ x: p.x, y: p.y, lines: tooltipLines(s.label, sc) })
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
          className="pointer-events-none absolute z-10 max-w-[240px] space-y-0.5 rounded-md border bg-popover px-2 py-1 text-[11px] leading-snug text-popover-foreground shadow-md"
          style={{ left: `${(hover.x / size) * 100}%`, top: `${(hover.y / size) * 100}%` }}
        >
          {hover.lines.map((l, i) => (
            <div key={l + i} className={i === 0 ? "font-medium" : "text-muted-foreground"}>
              {l}
            </div>
          ))}
        </div>
      )}


      {series.length > 1 && (
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          {series.map((s) => (
            <span key={s.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ background: s.color ?? palette[s.id]! }}
              />
              {s.label}
            </span>
          ))}
        </div>
      )}

      {!compact &&
        series.some((s) =>
          s.scores.some((sc) => sc.reliability === "unreliable" || sc.lowSample),
        ) && (
          <p className="mt-2 text-center text-[10px] text-muted-foreground">
            * low sample, or incomplete outcome tagging for that event family. Count axes
            are always scored per 90 minutes.
          </p>
        )}

    </div>
  );
}
