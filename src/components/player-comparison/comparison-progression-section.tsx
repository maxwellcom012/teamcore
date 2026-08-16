// Player Comparison — "Bars" section.
//
// Renders a category-titled block (Career Summary / Participation /
// Passing & Creation / Attacking / Defensive / Goalkeeping / Other) as
// a stack of statistics, each showing one horizontal progression bar
// per compared player. Values are read directly from the pure engine
// result (`MultiPlayerComparisonResult`) — same pipeline that feeds
// the classic table view, so every number is DB-backed.
//
// No calculations here. No caching. No mock data.

import { useMemo } from "react";
import type {
  MultiPlayerComparisonResult,
  MultiComparisonRow,
} from "@/lib/player-comparison";
import { ProgressionBar } from "./progression-bar";
import type { ComparisonSortMode } from "./multi-comparison-table";

export interface ComparisonProgressionSectionProps {
  title: string;
  result: MultiPlayerComparisonResult;
  playerLabels: string[];
  statisticIds: string[];
  /** Which value axis the bars represent: raw totals or per-90 rates. */
  mode: "raw" | "per90";
  /** Externally controlled sort (shared with the classic table). */
  sort?: ComparisonSortMode;
  sortDir?: "asc" | "desc";
  emptyLabel?: string;
}

function sortRows(
  rows: MultiComparisonRow[],
  mode: "raw" | "per90",
  sort: ComparisonSortMode | undefined,
  dir: "asc" | "desc",
): MultiComparisonRow[] {
  const copy = [...rows];
  copy.sort((a, b) => {
    let cmp = 0;
    if (!sort || sort.kind === "label") {
      cmp = a.label.localeCompare(b.label);
    } else {
      const av =
        sort.kind === "raw"
          ? a.cells[sort.playerIndex]?.raw
          : a.cells[sort.playerIndex]?.per90;
      const bv =
        sort.kind === "raw"
          ? b.cells[sort.playerIndex]?.raw
          : b.cells[sort.playerIndex]?.per90;
      const an = av == null || !Number.isFinite(av) ? -Infinity : av;
      const bn = bv == null || !Number.isFinite(bv) ? -Infinity : bv;
      cmp = an - bn;
    }
    return dir === "asc" ? cmp : -cmp;
  });
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const _touchMode = mode; // reserved for future per-mode secondary sort
  return copy;
}

export function ComparisonProgressionSection({
  title,
  result,
  playerLabels,
  statisticIds,
  mode,
  sort,
  sortDir = "asc",
  emptyLabel = "No statistics available for the current filters.",
}: ComparisonProgressionSectionProps) {
  const rows = useMemo(() => {
    const raw: MultiComparisonRow[] = [];
    for (const id of statisticIds) {
      const r = result.rows[id];
      if (r) raw.push(r);
    }
    return sortRows(raw, mode, sort, sortDir);
  }, [result, statisticIds, mode, sort, sortDir]);

  if (rows.length === 0) {
    return (
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
        <p className="text-sm text-muted-foreground">{emptyLabel}</p>
      </section>
    );
  }

  // Section header inherits the color of its dominant category.
  const dominantCategory = rows[0]?.category ?? "other";
  const headerColor = `var(--cat-${dominantCategory})`;

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border/60 bg-card/40 p-4">
      <div className="flex items-center gap-2">
        <span
          className="inline-block h-3 w-1 rounded-sm"
          style={{ background: headerColor }}
          aria-hidden
        />
        <h3 className="text-sm font-semibold uppercase tracking-wider text-foreground">
          {title}
        </h3>
      </div>

      <ul className="flex flex-col gap-4">
        {rows.map((row) => {
          // Some statistics are rates/aggregates that have no meaningful
          // per-90 form (minutes, appearances, percentages). For those we
          // fall back to the total so the per-90 view never shows a wall
          // of dashes.
          const supportsPer90 = row.cells.some((c) => c.per90 != null);
          const effectiveMode: "raw" | "per90" =
            mode === "per90" && !supportsPer90 ? "raw" : mode;
          // Row max across compared players for the chosen mode.
          const values = row.cells.map((c) =>
            effectiveMode === "raw" ? c.raw : c.per90,
          );
          let rowMax = 0;
          for (const v of values) {
            if (v != null && Number.isFinite(v) && v > rowMax) rowMax = v;
          }
          const leaderIdx =
            effectiveMode === "raw" ? row.leaderIndexRaw : row.leaderIndexPer90;
          return (
            <li key={row.id} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-foreground">
                  {row.label}
                  {row.lowerIsBetter ? (
                    <span
                      className="ml-1 text-[10px] uppercase text-muted-foreground"
                      title="Lower is better"
                    >
                      ↓
                    </span>
                  ) : null}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {effectiveMode === "raw" ? "Total" : "per 90"}
                  {mode === "per90" && !supportsPer90 ? " · n/a per 90" : ""}
                  {row.unit ? ` · ${row.unit}` : ""}
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                {row.cells.map((cell, i) => {
                  const value = effectiveMode === "raw" ? cell.raw : cell.per90;
                  const diff =
                    effectiveMode === "raw"
                      ? cell.diffFromLeaderRaw
                      : cell.diffFromLeaderPer90;

                  return (
                    <ProgressionBar
                      key={i}
                      playerLabel={playerLabels[i] ?? `Player ${i + 1}`}
                      value={value}
                      rowMax={rowMax}
                      unit={row.unit}
                      category={row.category}
                      isLeader={leaderIdx === i}
                      lowerIsBetter={row.lowerIsBetter}
                      diffFromLeader={diff}
                    />
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
