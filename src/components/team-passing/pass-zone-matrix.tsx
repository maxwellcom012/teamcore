// PASS MATRIX — origin zone → destination zone, the first-class team passing
// visualization. Rows are where the pass started, columns where it arrived.
// Only completed passes with both ends tagged appear: a destination for a pass
// that never arrived, or was never given an end point, would be invented.

import { useState } from "react";
import { ZONES, type ZoneMatrixCell } from "@/lib/team-passing";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Empty } from "./passing-primitives";

export function PassZoneMatrix({
  matrix,
  matrixMax,
}: {
  matrix: readonly ZoneMatrixCell[];
  matrixMax: number;
}) {
  const [hover, setHover] = useState<string | null>(null);
  if (matrix.length === 0) {
    return (
      <Empty>
        No pass has both a start and an end point tagged yet, so origin →
        destination cannot be shown.
      </Empty>
    );
  }

  const lookup = new Map(matrix.map((c) => [`${c.from}|${c.to}`, c.count]));
  const rowTotal = (from: number) =>
    matrix.filter((c) => c.from === from).reduce((a, c) => a + c.count, 0);
  const colTotal = (to: number) =>
    matrix.filter((c) => c.to === to).reduce((a, c) => a + c.count, 0);

  return (
    <div className="overflow-x-auto">
      <Table className="text-xs">
        <TableHeader>
          <TableRow>
            <TableHead className="sticky left-0 z-10 bg-card text-[11px]">From ↓ / To →</TableHead>
            {ZONES.map((z) => (
              <TableHead key={z.index} className="min-w-[46px] text-center text-[10px] leading-tight">
                {z.label}
              </TableHead>
            ))}
            <TableHead className="text-right text-[11px]">Played</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ZONES.map((from) => (
            <TableRow key={from.index}>
              <TableCell className="sticky left-0 z-10 bg-card whitespace-nowrap text-[11px] font-medium">
                {from.label}
              </TableCell>
              {ZONES.map((to) => {
                const key = `${from.index}|${to.index}`;
                const count = lookup.get(key) ?? 0;
                return (
                  <TableCell
                    key={to.index}
                    onMouseEnter={() => setHover(key)}
                    onMouseLeave={() => setHover(null)}
                    className="p-0 text-center tabular-nums"
                    title={`${from.label} → ${to.label}: ${count} completed`}
                  >
                    <div
                      className="flex h-8 items-center justify-center"
                      style={{
                        backgroundColor:
                          count > 0
                            ? `hsl(var(--primary) / ${0.12 + (count / Math.max(matrixMax, 1)) * 0.6})`
                            : undefined,
                        outline: hover === key ? "1px solid hsl(var(--primary))" : undefined,
                      }}
                    >
                      {count > 0 ? count : <span className="text-muted-foreground/40">·</span>}
                    </div>
                  </TableCell>
                );
              })}
              <TableCell className="text-right tabular-nums text-muted-foreground">
                {rowTotal(from.index)}
              </TableCell>
            </TableRow>
          ))}
          <TableRow>
            <TableCell className="sticky left-0 z-10 bg-card text-[11px] font-medium">
              Received
            </TableCell>
            {ZONES.map((z) => (
              <TableCell key={z.index} className="text-center tabular-nums text-muted-foreground">
                {colTotal(z.index)}
              </TableCell>
            ))}
            <TableCell />
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}
