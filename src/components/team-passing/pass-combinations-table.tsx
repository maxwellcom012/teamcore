// Most frequent player-to-player combinations. Passer and receiver come from
// the tagged event only — a combination is never inferred from proximity.

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PassCombination } from "@/lib/team-passing";
import { Empty, pct } from "./passing-primitives";
import type { NetworkPlayer } from "./pass-network-map";

export function PassCombinationsTable({
  combinations,
  roster,
  limit = 12,
}: {
  combinations: readonly PassCombination[];
  roster: Map<string, NetworkPlayer>;
  limit?: number;
}) {
  if (combinations.length === 0) {
    return <Empty>No pass has a tagged receiver yet, so no combination can be listed.</Empty>;
  }
  const name = (id: string) => {
    const p = roster.get(id);
    if (!p) return "Unknown player";
    return p.jersey != null ? `${p.jersey} · ${p.name}` : p.name;
  };
  return (
    <Table className="text-sm">
      <TableHeader>
        <TableRow>
          <TableHead>Combination</TableHead>
          <TableHead className="text-right">Passes</TableHead>
          <TableHead className="text-right">Completed</TableHead>
          <TableHead className="text-right">Completion</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {combinations.slice(0, limit).map((c) => (
          <TableRow key={`${c.from}-${c.to}`}>
            <TableCell className="whitespace-nowrap">
              {name(c.from)} <span className="text-muted-foreground">→</span> {name(c.to)}
            </TableCell>
            <TableCell className="text-right tabular-nums">{c.count}</TableCell>
            <TableCell className="text-right tabular-nums">{c.completed}</TableCell>
            <TableCell className="text-right tabular-nums text-muted-foreground">
              {pct(c.count > 0 ? (c.completed * 100) / c.count : null)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
