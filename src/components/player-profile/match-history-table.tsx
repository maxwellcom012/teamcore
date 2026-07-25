// Stateless Match History table for the Player Profile.

import { format } from "date-fns";
import { Link } from "@tanstack/react-router";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { MatchHistoryRow } from "./projections";

export function MatchHistoryTable({ rows }: { rows: MatchHistoryRow[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Match history</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No matches match the current filters.
          </p>
        ) : (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Match</TableHead>
                  <TableHead>Competition</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Position</TableHead>
                  <TableHead className="text-center">Started</TableHead>
                  <TableHead className="text-right">Minutes</TableHead>
                  <TableHead className="text-right">G</TableHead>
                  <TableHead className="text-right">A</TableHead>
                  <TableHead className="text-right">Y</TableHead>
                  <TableHead className="text-right">R</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.match_id}>
                    <TableCell className="font-medium">
                      <Link
                        to="/matches/$id"
                        params={{ id: r.match_id }}
                        className="hover:underline"
                      >
                        {r.competition_name ?? r.competition_type}
                      </Link>
                      <div className="text-xs text-muted-foreground capitalize">
                        {r.venue_type}
                      </div>
                    </TableCell>
                    <TableCell className="capitalize">
                      {r.competition_type.replace(/_/g, " ")}
                    </TableCell>
                    <TableCell>{format(new Date(r.kickoff_at), "PP")}</TableCell>
                    <TableCell>{r.position ?? "—"}</TableCell>
                    <TableCell className="text-center">
                      {r.is_starter ? (
                        <Badge variant="outline">Start</Badge>
                      ) : r.minutes > 0 ? (
                        <Badge variant="outline">Sub</Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.minutes}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.goals || "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.assists || "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.yellow_cards || "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.red_cards || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
