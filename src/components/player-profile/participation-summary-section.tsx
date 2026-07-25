// Stateless: renders the Participation Summary card.

import { format } from "date-fns";
import { Link } from "@tanstack/react-router";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { MatchHistoryRow, ParticipationSummary } from "./projections";

function pct(v: number | null): string {
  return v == null ? "—" : `${v.toFixed(0)}%`;
}

function num(v: number | null): string {
  if (v == null) return "—";
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

function MatchChip({ row }: { row: MatchHistoryRow }) {
  return (
    <Link
      to="/matches/$id"
      params={{ id: row.match_id }}
      className="flex items-center justify-between gap-3 rounded-md border border-border/60 px-3 py-2 text-sm hover:bg-muted/40"
    >
      <div className="flex flex-col leading-tight">
        <span className="font-medium">
          {row.competition_name ?? row.competition_type}
        </span>
        <span className="text-xs text-muted-foreground">
          {format(new Date(row.kickoff_at), "PPP")} · {row.venue_type}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <Badge variant="outline" className="text-xs">
          {row.is_starter ? "Start" : "Sub"}
        </Badge>
        <span className="text-xs tabular-nums text-muted-foreground">
          {row.minutes}&apos;
        </span>
      </div>
    </Link>
  );
}

export function ParticipationSummarySection({
  summary,
}: {
  summary: ParticipationSummary;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Participation summary</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Total Minutes" value={num(summary.total_minutes)} />
          <Stat label="Average Minutes" value={num(summary.average_minutes)} />
          <Stat label="Starter %" value={pct(summary.starter_pct)} />
          <Stat label="Substitute %" value={pct(summary.substitute_pct)} />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <div className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">
              Last match
            </div>
            {summary.last_match ? (
              <MatchChip row={summary.last_match} />
            ) : (
              <p className="text-sm text-muted-foreground">No matches in this filter.</p>
            )}
          </div>
          <div>
            <div className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">
              Last 5 matches
            </div>
            {summary.last_five.length === 0 ? (
              <p className="text-sm text-muted-foreground">No matches in this filter.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {summary.last_five.map((row) => (
                  <li key={row.match_id}>
                    <MatchChip row={row} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border/60 bg-muted/30 p-3">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}
