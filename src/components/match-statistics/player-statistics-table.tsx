// Stateless sortable table for the Player Statistics tab.

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type SortDirection = "asc" | "desc";

export type PlayerStatisticsColumnKey =
  | "player"
  | "position"
  | "matches"
  | "starts"
  | "minutes"
  | "goals"
  | "assists"
  | "yellow_cards"
  | "red_cards"
  | "minutes_per_match";

export interface PlayerStatisticsRow {
  player_id: string;
  player: string;
  position: string | null;
  matches: number;
  starts: number;
  minutes: number;
  goals: number;
  assists: number;
  yellow_cards: number;
  red_cards: number;
  minutes_per_match: number | null;
}

export interface PlayerStatisticsTableProps {
  rows: PlayerStatisticsRow[];
  sortKey: PlayerStatisticsColumnKey;
  sortDirection: SortDirection;
  onSort: (key: PlayerStatisticsColumnKey) => void;
}

const COLUMNS: Array<{
  key: PlayerStatisticsColumnKey;
  label: string;
  align?: "left" | "right";
  numeric?: boolean;
}> = [
  { key: "player", label: "Player" },
  { key: "position", label: "Position" },
  { key: "matches", label: "Matches", align: "right", numeric: true },
  { key: "starts", label: "Starts", align: "right", numeric: true },
  { key: "minutes", label: "Minutes", align: "right", numeric: true },
  { key: "goals", label: "Goals", align: "right", numeric: true },
  { key: "assists", label: "Assists", align: "right", numeric: true },
  { key: "yellow_cards", label: "Y", align: "right", numeric: true },
  { key: "red_cards", label: "R", align: "right", numeric: true },
  { key: "minutes_per_match", label: "Min/Match", align: "right", numeric: true },
];

function SortIcon({
  active,
  direction,
}: {
  active: boolean;
  direction: SortDirection;
}): ReactNode {
  if (!active) return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-50" />;
  return direction === "asc" ? (
    <ArrowUp className="ml-1 inline h-3 w-3" />
  ) : (
    <ArrowDown className="ml-1 inline h-3 w-3" />
  );
}

function fmt(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export function PlayerStatisticsTable({
  rows,
  sortKey,
  sortDirection,
  onSort,
}: PlayerStatisticsTableProps) {
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            {COLUMNS.map((c) => (
              <TableHead
                key={c.key}
                className={cn(
                  "cursor-pointer select-none",
                  c.align === "right" && "text-right",
                )}
                onClick={() => onSort(c.key)}
              >
                {c.label}
                <SortIcon active={sortKey === c.key} direction={sortDirection} />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={COLUMNS.length} className="text-center text-muted-foreground">
                No players match the current filters.
              </TableCell>
            </TableRow>
          )}
          {rows.map((r) => (
            <TableRow key={r.player_id}>
              <TableCell className="font-medium">{r.player}</TableCell>
              <TableCell>{r.position ?? "—"}</TableCell>
              <TableCell className="text-right">{fmt(r.matches)}</TableCell>
              <TableCell className="text-right">{fmt(r.starts)}</TableCell>
              <TableCell className="text-right">{fmt(r.minutes)}</TableCell>
              <TableCell className="text-right">{fmt(r.goals)}</TableCell>
              <TableCell className="text-right">{fmt(r.assists)}</TableCell>
              <TableCell className="text-right">{fmt(r.yellow_cards)}</TableCell>
              <TableCell className="text-right">{fmt(r.red_cards)}</TableCell>
              <TableCell className="text-right">{fmt(r.minutes_per_match)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
