// Group benchmark — every eligible player of the position group plotted on one
// axis per metric (strip / beeswarm plot, the standard squad-comparison view in
// professional platforms). Axis values are the real figures; the shaded band is
// the group's interquartile range and the solid line is the group median.
// Presentation only: all numbers come from buildBenchmarkRows.

import type { BenchmarkGroup, BenchmarkPlayer } from "@/lib/team-benchmarks";
import { displayedNumber, metricDistribution, metricRank } from "@/lib/team-benchmarks";
import { BAND_CLASS, bandOf, formatValue, sectionColor } from "./format";

const LANE_HEIGHT = 30;
// A dot carries a visible name label, so lanes must keep enough horizontal room
// for that label before two players may share the same lane.
const LABEL_GAP = 20;

function shortName(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0] as string;
  return `${(parts[0] as string).charAt(0)}. ${parts[parts.length - 1] as string}`;
}

interface Dot {
  player: BenchmarkPlayer;
  value: number;
  left: number;
  lane: number;
}

function layoutDots(rows: readonly BenchmarkPlayer[], metricId: string, min: number, max: number): Dot[] {
  const span = max - min;
  const dots = rows
    .map((player) => ({ player, value: displayedNumber(player.metrics[metricId]) }))
    .filter((entry): entry is { player: BenchmarkPlayer; value: number } => entry.value != null)
    .sort((a, b) => a.value - b.value)
    .map((entry) => ({
      ...entry,
      left: span > 0 ? 3 + ((entry.value - min) / span) * 94 : 50,
      lane: 0,
    }));
  // Stack near-identical values into extra lanes so no dot hides another.
  const laneEnds: number[] = [];
  for (const dot of dots) {
    let lane = 0;
    while (laneEnds[lane] != null && dot.left - (laneEnds[lane] as number) < LABEL_GAP) lane += 1;
    laneEnds[lane] = dot.left;
    dot.lane = lane;
  }
  return dots;
}

function minutesSize(minutes: number) {
  if (minutes >= 450) return 13;
  if (minutes >= 270) return 11;
  if (minutes >= 180) return 10;
  return 8.5;
}

export function BenchmarkStrip({
  rows,
  group,
  selectedId,
  onSelect,
}: {
  rows: BenchmarkPlayer[];
  group: BenchmarkGroup;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  let lastBlock: string | undefined;
  return (
    <div className="flex flex-col gap-1">
      {group.metrics.map((metric, metricIndex) => {
        const heading = metric.block && metric.block !== lastBlock ? metric.block : null;
        if (metric.block) lastBlock = metric.block;
        const blockHeading = heading ? (
          <div className={`text-[11px] font-semibold uppercase tracking-wider text-muted-foreground ${metricIndex === 0 ? "" : "pt-3"}`}>
            {heading}
          </div>
        ) : null;
        const stats = metricDistribution(rows, metric.id);
        const color = sectionColor(metric.section);
        if (stats.count === 0 || stats.min == null || stats.max == null) {
          return (
            <div key={metric.id}>
              {blockHeading}
              <div className="grid grid-cols-[150px_1fr] items-center gap-3 border-b border-border/40 py-2">
                <div className="text-xs font-medium">{metric.label}</div>
                <div className="text-xs text-muted-foreground">Not tagged</div>
              </div>
            </div>
          );
        }
        const span = stats.max - stats.min;
        const pct = (value: number) => (span > 0 ? 3 + ((value - stats.min!) / span) * 94 : 50);
        const dots = layoutDots(rows, metric.id, stats.min, stats.max);
        const lanes = Math.max(...dots.map((dot) => dot.lane)) + 1;
        return (
          <div key={metric.id}>
            {blockHeading}
            <div className="grid grid-cols-[150px_1fr] items-center gap-3 border-b border-border/40 py-2">
            <div className="min-w-0">
              <div className="truncate text-xs font-medium" title={metric.label}>{metric.label}</div>
              <div className="text-[10px] text-muted-foreground">
                median {formatValue(stats.median, metric.kind ?? "value", rows[0]?.metrics[metric.id]?.unit)}
              </div>
            </div>
            <div className="relative" style={{ height: `${lanes * LANE_HEIGHT + 20}px` }}>
              {/* Interquartile band = the group's normal range. */}
              {stats.p25 != null && stats.p75 != null && (
                <div
                  className="absolute top-0 bottom-5 rounded-sm bg-muted"
                  style={{ left: `${pct(stats.p25)}%`, width: `${Math.max(pct(stats.p75) - pct(stats.p25), 0.6)}%` }}
                  aria-hidden
                />
              )}
              <div className="absolute top-0 bottom-5 left-0 right-0 border-b border-border/60" aria-hidden />
              {stats.median != null && (
                <div
                  className="absolute top-0 bottom-5 w-px bg-foreground/50"
                  style={{ left: `${pct(stats.median)}%` }}
                  aria-hidden
                />
              )}
              {dots.map((dot) => {
                const value = dot.player.metrics[metric.id];
                const band = bandOf(value?.percentile);
                const size = minutesSize(dot.player.minutes);
                const selected = dot.player.id === selectedId;
                const rank = metricRank(rows, metric.id, dot.player.id);
                const align = dot.left > 82 ? "items-end" : dot.left < 18 ? "items-start" : "items-center";
                const shift = dot.left > 82 ? "-translate-x-full" : dot.left < 18 ? "translate-x-0" : "-translate-x-1/2";
                return (
                  <button
                    key={dot.player.id}
                    type="button"
                    onClick={() => onSelect(dot.player.id)}
                    className={`absolute flex flex-col ${align} ${shift} gap-0.5 transition-transform hover:z-20 hover:scale-105 ${selected ? "z-10" : ""}`}
                    style={{ left: `${dot.left}%`, top: `${dot.lane * LANE_HEIGHT + 1}px`, opacity: selectedId && !selected ? 0.5 : 1 }}
                    title={`${dot.player.name} — ${formatValue(dot.value, metric.kind ?? "value", value?.unit)}${metric.kind === "count" ? " per 90" : ""} · ${Math.round(dot.player.minutes)} min${rank ? ` · rank ${rank} of ${stats.count}` : ""}${band ? ` · ${band.label}` : ""}`}
                    aria-label={`${dot.player.name} ${metric.label}`}
                  >
                    <span
                      className={`rounded-full ${band ? BAND_CLASS[band.tone] : "bg-muted-foreground"} ${selected ? "ring-2 ring-offset-1 ring-foreground ring-offset-background" : ""}`}
                      style={{ width: `${size}px`, height: `${size}px` }}
                    />
                    <span className={`whitespace-nowrap text-[9px] leading-none ${selected ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
                      {shortName(dot.player.name)} {formatValue(dot.value, metric.kind ?? "value", value?.unit)}
                    </span>
                  </button>
                );
              })}
              <div className="absolute bottom-0 left-0 text-[10px] tabular-nums text-muted-foreground">
                {formatValue(stats.min, metric.kind ?? "value")}
              </div>
              <div className="absolute bottom-0 right-0 text-[10px] tabular-nums text-muted-foreground">
                {formatValue(stats.max, metric.kind ?? "value")}
              </div>
              <div className="absolute bottom-0 left-1/2 h-1 w-px" style={{ backgroundColor: color }} aria-hidden />
            </div>
            </div>
          </div>

        );
      })}
    </div>
  );
}
