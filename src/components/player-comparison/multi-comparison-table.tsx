// Stateless multi-player comparison section: one sortable table for a subset
// of statistic rows (typically one StatisticCategory). Renders Raw, Per90,
// and Difference vs leader for each player, with leader highlighting.

import { useMemo, useState } from "react";
import type {
  MultiComparisonRow,
  MultiPlayerComparisonResult,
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

export interface MultiComparisonTableProps {
  title: string;
  result: MultiPlayerComparisonResult;
  playerLabels: string[];
  /** Statistic ids to render, in the desired display order. Missing ids are skipped. */
  statisticIds: string[];
  /** Empty-state hint. */
  emptyLabel?: string;
}

type SortKey =
  | { kind: "label" }
  | { kind: "raw"; playerIndex: number }
  | { kind: "per90"; playerIndex: number };

type SortDir = "asc" | "desc";

function sameSort(a: SortKey, b: SortKey): boolean {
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

function compareRows(
  a: MultiComparisonRow,
  b: MultiComparisonRow,
  key: SortKey,
  dir: SortDir,
): number {
  let cmp = 0;
  if (key.kind === "label") {
    cmp = a.label.localeCompare(b.label);
  } else {
    const av =
      key.kind === "raw"
        ? a.cells[key.playerIndex]?.raw
        : a.cells[key.playerIndex]?.per90;
    const bv =
      key.kind === "raw"
        ? b.cells[key.playerIndex]?.raw
        : b.cells[key.playerIndex]?.per90;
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
}: MultiComparisonTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>({ kind: "label" });
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const rows = useMemo(() => {
    const out: MultiComparisonRow[] = [];
    for (const id of statisticIds) {
      const r = result.rows[id];
      if (r) out.push(r);
    }
    out.sort((a, b) => compareRows(a, b, sortKey, sortDir));
    return out;
  }, [result, statisticIds, sortKey, sortDir]);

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

  const toggle = (next: SortKey) => {
    if (sameSort(sortKey, next)) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(next);
      setSortDir(next.kind === "label" ? "asc" : "desc");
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
              <TableHead className="min-w-[180px]">
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-2 h-7 px-2"
                  onClick={() => toggle({ kind: "label" })}
                >
                  Statistic
                  <SortIcon active={sortKey.kind === "label"} />
                </Button>
              </TableHead>
              {playerLabels.map((label, i) => (
                <TableHead key={i} className="min-w-[140px]">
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
                      >
                        Raw
                        <SortIcon
                          active={
                            sortKey.kind === "raw" && sortKey.playerIndex === i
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
                      >
                        /90
                        <SortIcon
                          active={
                            sortKey.kind === "per90" && sortKey.playerIndex === i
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
            {rows.map((row) => (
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
                  const leaderRaw = cell.isLeaderRaw;
                  const leaderPer90 = cell.isLeaderPer90;
                  return (
                    <TableCell key={i} className="align-top">
                      <div
                        className={cn(
                          "flex flex-col gap-0.5 text-sm",
                          (leaderRaw || leaderPer90) && "font-semibold",
                        )}
                      >
                        <div
                          className={cn(
                            "tabular-nums",
                            leaderRaw && "text-primary",
                          )}
                        >
                          {formatNumber(cell.raw, row.unit)}
                          {!leaderRaw && cell.diffFromLeaderRaw != null && cell.raw != null ? (
                            <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                              ({formatDiff(cell.diffFromLeaderRaw)})
                            </span>
                          ) : null}
                        </div>
                        <div
                          className={cn(
                            "text-[11px] tabular-nums text-muted-foreground",
                            leaderPer90 && "text-primary",
                          )}
                        >
                          {cell.per90 != null
                            ? `per 90: ${cell.per90.toFixed(2)}`
                            : ""}
                          {!leaderPer90 &&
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
