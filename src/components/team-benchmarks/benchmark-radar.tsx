// Percentile "pizza" radar — the presentation standard used by professional
// football analysis platforms. Each slice length is the player's percentile
// inside their own position group; the raw per-90 / ratio value is printed on
// the slice. Rendering only, no calculations.

import { useState } from "react";
import type { BenchmarkGroup, BenchmarkPlayer } from "@/lib/team-benchmarks";
import { bandOf, formatBenchmarkValue, sectionColor } from "./format";

const SIZE = 340;
const CENTER = SIZE / 2;
const R_MAX = 118;
const R_MIN = 26;

function polar(angle: number, radius: number) {
  const rad = (angle - 90) * (Math.PI / 180);
  return { x: CENTER + radius * Math.cos(rad), y: CENTER + radius * Math.sin(rad) };
}

function slicePath(startAngle: number, endAngle: number, radius: number) {
  const outerStart = polar(startAngle, radius);
  const outerEnd = polar(endAngle, radius);
  const innerEnd = polar(endAngle, R_MIN);
  const innerStart = polar(startAngle, R_MIN);
  const large = endAngle - startAngle > 180 ? 1 : 0;
  return [
    `M ${innerStart.x} ${innerStart.y}`,
    `L ${outerStart.x} ${outerStart.y}`,
    `A ${radius} ${radius} 0 ${large} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${R_MIN} ${R_MIN} 0 ${large} 0 ${innerStart.x} ${innerStart.y}`,
    "Z",
  ].join(" ");
}

export function BenchmarkRadar({ player, group }: { player: BenchmarkPlayer; group: BenchmarkGroup }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const metrics = group.metrics;
  const step = 360 / metrics.length;
  const ranked = metrics.filter((m) => player.metrics[m.id]?.percentile != null).length;

  if (ranked === 0) {
    return <div className="py-16 text-center text-sm text-muted-foreground">Not tagged</div>;
  }

  const active = hovered ? metrics.find((m) => m.id === hovered) : null;
  const activeValue = active ? player.metrics[active.id] : undefined;

  return (
    <div className="flex flex-col items-center gap-3">
      <svg viewBox={`-62 -6 ${SIZE + 124} ${SIZE + 12}`} className="w-full max-w-[420px]" role="img" aria-label={`${player.name} percentile profile`}>
        {[25, 50, 75, 100].map((ring) => (
          <circle
            key={ring}
            cx={CENTER}
            cy={CENTER}
            r={R_MIN + ((R_MAX - R_MIN) * ring) / 100}
            fill="none"
            stroke="var(--color-border)"
            strokeWidth={ring === 50 ? 1.4 : 0.7}
            strokeDasharray={ring === 50 ? "4 4" : undefined}
          />
        ))}
        {metrics.map((m, index) => {
          const value = player.metrics[m.id];
          const percentile = value?.percentile ?? null;
          const start = index * step + 1.5;
          const end = (index + 1) * step - 1.5;
          const radius = percentile == null ? R_MIN : R_MIN + ((R_MAX - R_MIN) * percentile) / 100;
          const color = sectionColor(m.section);
          const mid = (start + end) / 2;
          const labelPos = polar(mid, R_MAX + 20);
          const valuePos = polar(mid, Math.max(radius - 12, R_MIN + 12));
          return (
            <g key={m.id} onMouseEnter={() => setHovered(m.id)} onMouseLeave={() => setHovered(null)}>
              <path d={slicePath(start, end, R_MAX)} fill={color} opacity={0.08} />
              {percentile != null && (
                <path d={slicePath(start, end, radius)} fill={color} opacity={hovered === m.id ? 0.95 : 0.75} />
              )}
              {percentile != null && percentile > 18 && (
                <text x={valuePos.x} y={valuePos.y} textAnchor="middle" dominantBaseline="middle" fontSize={9} fill="var(--color-background)" fontWeight={600}>
                  {formatBenchmarkValue(value)}
                </text>
              )}
              <text
                x={labelPos.x}
                y={labelPos.y}
                textAnchor={labelPos.x > CENTER + 6 ? "start" : labelPos.x < CENTER - 6 ? "end" : "middle"}
                dominantBaseline="middle"
                fontSize={9.5}
                fill="var(--color-muted-foreground)"
              >
                {m.label}
              </text>
            </g>
          );
        })}
        <text x={CENTER} y={CENTER - 5} textAnchor="middle" fontSize={11} fontWeight={600} fill="var(--color-foreground)">
          {player.name.split(" ")[0]}
        </text>
        <text x={CENTER} y={CENTER + 9} textAnchor="middle" fontSize={9} fill="var(--color-muted-foreground)">
          {Math.round(player.minutes)} min
        </text>
      </svg>
      {(() => {
        const blocks: { label: string; color: string }[] = [];
        for (const m of metrics) {
          if (!m.block || blocks.some((b) => b.label === m.block)) continue;
          blocks.push({ label: m.block, color: sectionColor(m.section) });
        }
        return blocks.length > 1 ? (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
            {blocks.map((b) => (
              <span key={b.label} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: b.color }} />
                {b.label}
              </span>
            ))}
          </div>
        ) : null;
      })()}
      <p className="min-h-[2.5rem] text-center text-xs text-muted-foreground">
        {active && activeValue ? (
          <>
            <span className="font-medium text-foreground">{active.label}</span>: {formatBenchmarkValue(activeValue)}
            {activeValue.kind === "count" ? " per 90" : ""}
            {activeValue.percentile == null
              ? " — no group ranking"
              : ` — better than ${Math.round(activeValue.percentile)}% of this position group (${bandOf(activeValue.percentile)?.label})`}
          </>
        ) : (
          "Slice length = the player's rank inside this position group. The dashed ring is the group average. Hover a slice for detail."
        )}
      </p>
    </div>
  );
}
