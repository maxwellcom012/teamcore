// Stateless summary view over the Team Statistics Engine output.

import type { TeamStatisticSet } from "@/lib/team-statistics";
import { Card, CardContent } from "@/components/ui/card";

interface Row {
  id: string;
  label: string;
}

const ROWS: Row[] = [
  { id: "matches", label: "Matches" },
  { id: "wins", label: "Wins" },
  { id: "draws", label: "Draws" },
  { id: "losses", label: "Losses" },
  { id: "goals_for", label: "Goals For" },
  { id: "goals_against", label: "Goals Against" },
  { id: "goal_difference", label: "Goal Difference" },
  { id: "clean_sheets", label: "Clean Sheets" },
  { id: "total_passes", label: "Passes" },
  { id: "shots", label: "Shots" },
];

function fmt(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

export interface TeamStatisticsSummaryProps {
  stats: TeamStatisticSet;
}

export function TeamStatisticsSummary({ stats }: TeamStatisticsSummaryProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {ROWS.map(({ id, label }) => {
        const r = stats[id];
        if (!r) return null;
        return (
          <Card key={id}>
            <CardContent className="flex flex-col gap-1 p-4">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                {label}
              </div>
              <div className="text-2xl font-semibold leading-tight">{fmt(r.raw)}</div>
              <div className="text-xs text-muted-foreground">
                {r.perMatch == null ? "\u00A0" : `per match: ${r.perMatch.toFixed(2)}`}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
