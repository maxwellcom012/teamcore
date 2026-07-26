import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { StoredActionRow } from "@/lib/time-breakdown/core/types";

function pct(part: number, total: number): string {
  if (total <= 0) return "—";
  return `${Math.round((part / total) * 100)}%`;
}

export function ActionsSummaryTable({ rows }: { rows: StoredActionRow[] }) {
  const attacking = rows.filter((r) => r.category === "attacking");
  const defending = rows.filter((r) => r.category === "defending");

  const totals = (list: StoredActionRow[]) =>
    list.reduce(
      (acc, r) => ({
        total: acc.total + r.total_count,
        good: acc.good + r.good_count,
        bad: acc.bad + r.bad_count,
      }),
      { total: 0, good: 0, bad: 0 },
    );

  const renderSection = (label: string, list: StoredActionRow[]) => {
    if (list.length === 0) return null;
    const sum = totals(list);
    return (
      <div className="rounded-xl border border-border/60 bg-card/40">
        <div className="flex items-center justify-between px-4 py-2">
          <h4 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </h4>
          <Badge variant="outline">
            {sum.total} · {pct(sum.good, sum.total)} good
          </Badge>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Action</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Good</TableHead>
              <TableHead className="text-right">Bad</TableHead>
              <TableHead className="text-right">Good %</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list
              .slice()
              .sort((a, b) => b.total_count - a.total_count)
              .map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.action_label}</TableCell>
                  <TableCell className="text-right">{r.total_count}</TableCell>
                  <TableCell className="text-right text-emerald-600 dark:text-emerald-400">
                    {r.good_count}
                  </TableCell>
                  <TableCell className="text-right text-red-600 dark:text-red-400">
                    {r.bad_count}
                  </TableCell>
                  <TableCell className="text-right">{pct(r.good_count, r.total_count)}</TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>
    );
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {renderSection("Attacking", attacking)}
      {renderSection("Defending", defending)}
    </div>
  );
}
