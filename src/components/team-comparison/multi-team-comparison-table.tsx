// Stateless multi-team comparison table. Renders Raw and Per Match values
// for each team with best / second / worst / tie highlighting driven by
// the pure ranks helper. Sortable by statistic label or by any team column
// (raw or per-match), ascending/descending — sorting NEVER re-runs the
// Team Statistics Engine.

import { useMemo, useState } from "react";
import {
  rankTeamValues,
  type TeamComparisonResult,
  type TeamComparisonRow,
  type TeamValueRank,
} from "@/lib/team-comparison";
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

export type TeamComparisonSortMode =
  | { kind: "label" }
  | { kind: "raw"; teamIndex: number }
  | { kind: "perMatch"; teamIndex: number };

export interface MultiTeamComparisonTableProps {
  title: string;
  result: TeamComparisonResult;
  teamLabels: string[];
  statisticIds: string[];
  emptyLabel?: string;
  sort?: TeamComparisonSortMode;
  sortDir?: "asc" | "desc";
}

interface RankedRow {
  row: TeamComparisonRow;
  rawRanks: TeamValueRank[];
  perMatchRanks: TeamValueRank[];
}

function sameSort(a: TeamComparisonSortMode, b: TeamComparisonSortMode): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "label" || b.kind === "label") return a.kind === b.kind;
  return a.teamIndex === (b as { teamIndex: number }).teamIndex;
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

function rankClass(rank: TeamValueRank): string {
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
  key: TeamComparisonSortMode,
  dir: "asc" | "desc",
): number {
  let cmp = 0;
  if (key.kind === "label") {
    cmp = a.row.label.localeCompare(b.row.label);
  } else {
    const av =
      key.kind === "raw"
        ? a.row.cells[key.teamIndex]?.raw
        : a.row.cells[key.teamIndex]?.perMatch;
    const bv =
      key.kind === "raw"
        ? b.row.cells[key.teamIndex]?.raw
        : b.row.cells[key.teamIndex]?.perMatch;
    const an = av == null || !Number.isFinite(av) ? -Infinity : av;
    const bn = bv == null || !Number.isFinite(bv) ? -Infinity : bv;
    cmp = an - bn;
  }
  return dir === "asc" ? cmp : -cmp;
}

export function MultiTeamComparisonTable({
  title,
  result,
  teamLabels,
  statisticIds,
  emptyLabel = "No statistics available for the current filters.",
  sort: sortProp,
  sortDir: sortDirProp,
}: MultiTeamComparisonTableProps) {
  const [localSort, setLocalSort] = useState<TeamComparisonSortMode>({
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
      const rawRanks = rankTeamValues(
        row.cells.map((c) => c.raw),
        row.lowerIsBetter,
      );
      const perMatchRanks = rankTeamValues(
        row.cells.map((c) => c.perMatch),
        row.lowerIsBetter,
      );
      out.push({ row, rawRanks, perMatchRanks });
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

  const toggle = (next: TeamComparisonSortMode) => {
    if (controlled) return;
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
              {teamLabels.map((label, i) => (
                <TableHead key={i} className="min-w-[125px] sm:min-w-[160px]">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-semibold text-foreground">
                      {label}
                    </span>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-[10px]"
                        onClick={() => toggle({ kind: "raw", teamIndex: i })}
                        disabled={controlled}
                      >
                        Raw
                        <SortIcon
                          active={sort.kind === "raw" && sort.teamIndex === i}
                        />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-[10px]"
                        onClick={() =>
                          toggle({ kind: "perMatch", teamIndex: i })
                        }
                        disabled={controlled}
                      >
                        /Match
                        <SortIcon
                          active={
                            sort.kind === "perMatch" && sort.teamIndex === i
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
            {ranked.map(({ row, rawRanks, perMatchRanks }) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium text-sm">
                  {row.label}
                </TableCell>
                {row.cells.map((cell, i) => (
                  <TableCell key={i} className="align-top">
                    <div className="flex flex-col gap-0.5 text-xs">
                      <span className={cn("text-sm", rankClass(rawRanks[i]))}>
                        {formatNumber(cell.raw, row.unit)}
                        {!cell.isLeaderRaw &&
                          cell.diffFromLeaderRaw != null && (
                            <span className="ml-1 text-[10px] text-muted-foreground">
                              ({formatDiff(cell.diffFromLeaderRaw)})
                            </span>
                          )}
                      </span>
                      <span
                        className={cn(
                          "text-[11px] text-muted-foreground",
                          rankClass(perMatchRanks[i]),
                        )}
                      >
                        {cell.perMatch != null
                          ? `${formatNumber(cell.perMatch, row.unit)} /match`
                          : "—"}
                      </span>
                    </div>
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
