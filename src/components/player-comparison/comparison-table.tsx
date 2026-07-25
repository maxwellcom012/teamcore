// Stateless comparison table. Consumes a PlayerComparisonResult produced by
// the Player Comparison Engine and renders one row per statistic id.
// No calculations, no ranking — just alignment display.

import type { PlayerComparisonResult } from "@/lib/player-comparison";
import type { StatisticResult } from "@/lib/player-statistics";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface ComparisonTableProps {
  result: PlayerComparisonResult;
  aLabel: string;
  bLabel: string;
}

function formatValue(r: StatisticResult | null): string {
  if (!r) return "—";
  const n = r.raw;
  if (!Number.isFinite(n)) return "—";
  const s = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return r.unit ? `${s} ${r.unit}` : s;
}

function formatPer90(r: StatisticResult | null): string {
  if (!r || r.per90 == null) return "";
  return `per 90: ${r.per90.toFixed(2)}`;
}

export function ComparisonTable({ result, aLabel, bLabel }: ComparisonTableProps) {
  if (result.statisticIds.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No statistics to compare for the current filters.
      </p>
    );
  }

  return (
    <div className="rounded-md border border-border/60">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[45%]">Statistic</TableHead>
            <TableHead>{aLabel}</TableHead>
            <TableHead>{bLabel}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {result.statisticIds.map((id) => {
            const row = result.rows[id];
            if (!row) return null;
            return (
              <TableRow key={id}>
                <TableCell className="font-medium">{row.label}</TableCell>
                <TableCell>
                  <div>{formatValue(row.a)}</div>
                  <div className="text-xs text-muted-foreground">{formatPer90(row.a)}</div>
                </TableCell>
                <TableCell>
                  <div>{formatValue(row.b)}</div>
                  <div className="text-xs text-muted-foreground">{formatPer90(row.b)}</div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
