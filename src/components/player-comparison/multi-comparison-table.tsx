// Stateless multi-player comparison section. Renders Raw, Per90, and
// Difference vs the leader for each player, with best/second/worst/tie
// highlighting driven by the pure ranks helper. Sortable by statistic
// label or by any player column (raw or per90), ascending/descending.

import { useMemo, useState } from "react";
import {
  isLowerBetterMetric,
  rankValues,
  type MultiComparisonRow,
  type MultiPlayerComparisonResult,
  type ValueRank,
} from "@/lib/player-comparison";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type ComparisonSortMode =
  | { kind: "label" }
  | { kind: "raw"; playerIndex: number }
  | { kind: "per90"; playerIndex: number };

export interface MultiComparisonTableProps {
  title: string;
  result: MultiPlayerComparisonResult;
  playerLabels: string[];
  /** Statistic ids to render, in the desired display order. Missing ids are skipped. */
  statisticIds: string[];
  emptyLabel?: string;
  /** Externally controlled sort (used by the shared toolbar). */
  sort?: ComparisonSortMode;
  sortDir?: "asc" | "desc";
}

interface RankedRow {
  row: MultiComparisonRow;
  rawRanks: ValueRank[];
  per90Ranks: ValueRank[];
}

function sameSort(a: ComparisonSortMode, b: ComparisonSortMode): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "label" || b.kind === "label") return a.kind === b.kind;
  return a.playerIndex === (b as { playerIndex: number }).playerIndex;
}

function formatNumber(n: number | null, unit?: string): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const s = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return unit ? `${s} ${unit}` : s;
}

function formatDiff(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "";
  if (n === 0) return "±0";
  const s = Math.abs(n) < 10 ? n.toFixed(2) : n.toFixed(1);
  return n > 0 ? `+${s}` : s;
}

function rankClass(rank: ValueRank): string {
  switch (rank) {
    case "best":
      return "text-primary font-semibold";
    case "second":
      return "text-foreground font-medium";
    case "worst":
      return "text-destructive";
    default:
      return "";
  }
}

function compareRows(
  a: RankedRow,
  b: RankedRow,
  key: ComparisonSortMode,
  dir: "asc" | "desc",
): number {
  let cmp = 0;
  if (key.kind === "label") {
    cmp = a.row.label.localeCompare(b.row.label);
  } else {
    const av =
      key.kind === "raw"
        ? a.row.cells[key.playerIndex]?.raw
        : a.row.cells[key.playerIndex]?.per90;
    const bv =
      key.kind === "raw"
        ? b.row.cells[key.playerIndex]?.raw
        : b.row.cells[key.playerIndex]?.per90;
    const an = av == null || !Number.isFinite(av) ? -Infinity : av;
    const bn = bv == null || !Number.isFinite(bv) ? -Infinity : bv;
    cmp = an - bn;
  }
  return dir === "asc" ? cmp : -cmp;
}

export function MultiComparisonTable({
  title,
  result,
  playerLabels,
  statisticIds,
  emptyLabel = "No statistics available for the current filters.",
  sort: sortProp,
  sortDir: sortDirProp,
}: MultiComparisonTableProps) {
  const [localSort, setLocalSort] = useState<ComparisonSortMode>({
    kind: "label",
  });
  const [localDir, setLocalDir] = useState<"asc" | "desc">("asc");

  const sort = sortProp ?? localSort;
  const sortDir = sortDirProp ?? localDir;
  const controlled = sortProp !== undefined;

  const ranked = useMemo<RankedRow[]>(() => {
    const out: RankedRow[] = [];
    for (const id of statisticIds) {
      const row = result.rows[id];
      if (!row) continue;
      const lower = isLowerBetterMetric(row.category, row.id);
      const rawRanks = rankValues(
        row.cells.map((c) => c.raw),
        lower,
      );
      const per90Ranks = rankValues(
        row.cells.map((c) => c.per90),
        lower,
      );
      out.push({ row, rawRanks, per90Ranks });
    }
    out.sort((a, b) => compareRows(a, b, sort, sortDir));
    return out;
  }, [result, statisticIds, sort, sortDir]);

  if (ranked.length === 0) {
    return (
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
        <p className="text-sm text-muted-foreground">{emptyLabel}</p>
      </section>
    );
  }

  const toggle = (next: ComparisonSortMode) => {
    if (controlled) return; // external control ignores header clicks
    if (sameSort(localSort, next)) {
      setLocalDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setLocalSort(next);
      setLocalDir(next.kind === "label" ? "asc" : "desc");
    }
  };

  const SortIcon = ({ active }: { active: boolean }) =>
    !active ? (
      <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-40" />
    ) : sortDir === "asc" ? (
      <ArrowUp className="ml-1 inline h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3" />
    );

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      <div className="rounded-md border border-border/60 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="sticky left-0 z-10 min-w-[150px] bg-card sm:min-w-[200px]">
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-2 h-7 px-2"
                  onClick={() => toggle({ kind: "label" })}
                  disabled={controlled}
                >
                  Statistic
                  <SortIcon active={sort.kind === "label"} />
                </Button>
              </TableHead>
              {playerLabels.map((label, i) => (
                <TableHead key={i} className="min-w-[120px] sm:min-w-[150px]">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-semibold text-foreground">
                      {label}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-[10px]"
                        onClick={() => toggle({ kind: "raw", playerIndex: i })}
                        disabled={controlled}
                      >
                        Raw
                        <SortIcon
                          active={
                            sort.kind === "raw" && sort.playerIndex === i
                          }
                        />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-[10px]"
                        onClick={() =>
                          toggle({ kind: "per90", playerIndex: i })
                        }
                        disabled={controlled}
                      >
                        /90
                        <SortIcon
                          active={
                            sort.kind === "per90" && sort.playerIndex === i
                          }
                        />
                      </Button>
                    </div>
                  </div>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {ranked.map(({ row, rawRanks, per90Ranks }) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">
                  {row.label}
                  {row.lowerIsBetter ? (
                    <span
                      className="ml-1 text-[10px] uppercase text-muted-foreground"
                      title="Lower is better"
                    >
                      ↓
                    </span>
                  ) : null}
                </TableCell>
                {row.cells.map((cell, i) => {
                  const rRank = rawRanks[i];
                  const pRank = per90Ranks[i];
                  return (
                    <TableCell key={i} className="align-top">
                      <div className="flex flex-col gap-0.5 text-sm">
                        <div className={cn("tabular-nums", rankClass(rRank))}>
                          {formatNumber(cell.raw, row.unit)}
                          {rRank !== "best" &&
                          cell.diffFromLeaderRaw != null &&
                          cell.raw != null ? (
                            <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                              ({formatDiff(cell.diffFromLeaderRaw)})
                            </span>
                          ) : null}
                        </div>
                        <div
                          className={cn(
                            "text-[11px] tabular-nums text-muted-foreground",
                            rankClass(pRank),
                          )}
                        >
                          {cell.per90 != null
                            ? `per 90: ${cell.per90.toFixed(2)}`
                            : ""}
                          {pRank !== "best" &&
                          cell.diffFromLeaderPer90 != null &&
                          cell.per90 != null ? (
                            <span className="ml-1">
                              ({formatDiff(cell.diffFromLeaderPer90)})
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
