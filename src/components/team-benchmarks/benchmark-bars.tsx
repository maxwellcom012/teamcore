// Coach view of the group benchmark: one horizontal bar chart per metric with the
// real figure written at the end of each bar. No percentiles, no negative deltas,
// no statistical bands — just who did how much. Presentation only.

import type { BenchmarkGroup, BenchmarkPlayer } from "@/lib/team-benchmarks";
import { coachNumber, coachText } from "./format";

interface Entry {
  player: BenchmarkPlayer;
  number: number;
  text: string;
}

function entries(rows: readonly BenchmarkPlayer[], metricId: string): Entry[] {
  return rows
    .map((player) => {
      const value = player.metrics[metricId];
      const number = coachNumber(value);
      return number == null ? null : { player, number, text: coachText(value) };
    })
    .filter((entry): entry is Entry => entry != null)
    .sort((a, b) => b.number - a.number);
}

export function BenchmarkBars({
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
  // Goals − xG is the kind of ±number the coach asked us not to show.
  const metrics = group.metrics.filter((metric) => metric.id !== "goals_minus_xg" && metric.id !== "xg_per_shot");
  return (
    <div className="flex flex-col gap-5">
      {metrics.map((metric) => {
        const list = entries(rows, metric.id);
        const max = list.length ? Math.max(...list.map((entry) => entry.number)) : 0;
        return (
          <div key={metric.id} className="flex flex-col gap-1">
            <div className="text-sm font-semibold">{metric.label}</div>
            {list.length === 0 || max <= 0 ? (
              <p className="text-xs text-muted-foreground">Not recorded in these matches</p>
            ) : (
              list.map((entry) => {
                const selected = entry.player.id === selectedId;
                return (
                  <button
                    key={entry.player.id}
                    type="button"
                    onClick={() => onSelect(entry.player.id)}
                    className={`grid grid-cols-[150px_1fr] items-center gap-3 rounded-md px-1 py-0.5 text-left hover:bg-muted/50 ${selected ? "bg-muted/60" : ""}`}
                  >
                    <span className="truncate text-xs" title={`${entry.player.name} · ${Math.round(entry.player.minutes)} minutes played`}>
                      {entry.player.name}
                    </span>
                    <span className="flex items-center gap-2">
                      <span
                        className={`h-3.5 rounded-sm ${selected ? "bg-primary" : "bg-primary/60"}`}
                        style={{ width: `${Math.max((entry.number / max) * 100, 2)}%` }}
                        aria-hidden
                      />
                      <span className="whitespace-nowrap text-xs font-semibold tabular-nums">{entry.text}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        );
      })}
    </div>
  );
}
