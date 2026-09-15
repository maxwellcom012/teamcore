// Sortable table for a section of team statistics. Stateless external API:
// the parent passes results and the table owns local sort state. Sorting
// touches only the visible rows — it never re-runs the statistics engine.

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

import type { TeamStatisticResult } from "@/lib/team-statistics";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type SortField = "label" | "raw" | "perMatch" | "per90";
type SortDir = "asc" | "desc";

export interface TeamStatisticsTableProps {
  results: TeamStatisticResult[];
  emptyLabel?: string;
  defaultSort?: { field: SortField; dir: SortDir };
}

function formatNumber(n: number | null, unit?: string): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const s = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return unit ? `${s} ${unit}` : s;
}

function compareRows(
  a: TeamStatisticResult,
  b: TeamStatisticResult,
  field: SortField,
  dir: SortDir,
): number {
  let cmp = 0;
  if (field === "label") {
    cmp = a.label.localeCompare(b.label);
  } else {
    const pick = (r: TeamStatisticResult) =>
      field === "raw" ? r.raw : field === "per90" ? r.per90 : r.perMatch;
    const av = pick(a);
    const bv = pick(b);
    const an = av == null || !Number.isFinite(av) ? -Infinity : av;
    const bn = bv == null || !Number.isFinite(bv) ? -Infinity : bv;
    cmp = an - bn;
  }
  return dir === "asc" ? cmp : -cmp;
}

export function TeamStatisticsTable({
  results,
  emptyLabel = "No statistics available for the current filters.",
  defaultSort = { field: "label", dir: "asc" },
}: TeamStatisticsTableProps) {
  const [field, setField] = useState<SortField>(defaultSort.field);
  const [dir, setDir] = useState<SortDir>(defaultSort.dir);

  const rows = useMemo(() => {
    const copy = [...results];
    copy.sort((a, b) => compareRows(a, b, field, dir));
    return copy;
  }, [results, field, dir]);

  if (results.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;
  }

  const toggleField = (next: SortField) => {
    if (next === field) {
      setDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setField(next);
      setDir(next === "label" ? "asc" : "desc");
    }
  };

  const SortIcon = ({ active }: { active: boolean }) =>
    !active ? (
      <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-40" />
    ) : dir === "asc" ? (
      <ArrowUp className="ml-1 inline h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3" />
    );

  const sortValue = `${field}-${dir}`;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-end">
        <Select
          value={sortValue}
          onValueChange={(v) => {
            const [f, d] = v.split("-") as [SortField, SortDir];
            setField(f);
            setDir(d);
          }}
        >
          <SelectTrigger className="h-8 w-full text-xs sm:w-[200px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="label-asc">Alphabetical (A → Z)</SelectItem>
            <SelectItem value="label-desc">Alphabetical (Z → A)</SelectItem>
            <SelectItem value="raw-desc">Raw · Highest first</SelectItem>
            <SelectItem value="raw-asc">Raw · Lowest first</SelectItem>
            <SelectItem value="perMatch-desc">Per Match · Highest</SelectItem>
            <SelectItem value="perMatch-asc">Per Match · Lowest</SelectItem>
            <SelectItem value="per90-desc">Per 90 · Highest</SelectItem>
            <SelectItem value="per90-asc">Per 90 · Lowest</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="rounded-md border border-border/60 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="sticky left-0 z-10 min-w-[160px] bg-card sm:min-w-[220px]">
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-2 h-7 px-2"
                  onClick={() => toggleField("label")}
                >
                  Statistic
                  <SortIcon active={field === "label"} />
                </Button>
              </TableHead>
              <TableHead className="min-w-[120px] text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto h-7 px-2"
                  onClick={() => toggleField("raw")}
                >
                  Raw
                  <SortIcon active={field === "raw"} />
                </Button>
              </TableHead>
              <TableHead className="min-w-[120px] text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto h-7 px-2"
                  onClick={() => toggleField("perMatch")}
                >
                  Per Match
                  <SortIcon active={field === "perMatch"} />
                </Button>
              </TableHead>
              <TableHead className="min-w-[110px] text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto h-7 px-2"
                  onClick={() => toggleField("per90")}
                >
                  Per 90
                  <SortIcon active={field === "per90"} />
                </Button>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="sticky left-0 z-10 bg-card font-medium">{r.label}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(r.raw, r.unit)}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatNumber(r.perMatch, r.unit)}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {formatNumber(r.per90, r.unit)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
