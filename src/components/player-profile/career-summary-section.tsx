// Stateless: renders the Career Summary grid from a PlayerStatisticSet.

import type { PlayerStatisticSet } from "@/lib/player-statistics";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const CAREER_IDS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "matches_played", label: "Matches Played" },
  { id: "starts", label: "Starts" },
  { id: "substitute_appearances", label: "Substitute Appearances" },
  { id: "minutes_played", label: "Minutes Played" },
  { id: "minutes_per_match", label: "Minutes / Match" },
  { id: "goals", label: "Goals" },
  { id: "assists", label: "Assists" },
  { id: "yellow_cards", label: "Yellow Cards" },
  { id: "red_cards", label: "Red Cards" },
];

function fmt(raw: number, unit?: string): string {
  if (!Number.isFinite(raw)) return "—";
  const rounded = Number.isInteger(raw) ? String(raw) : raw.toFixed(2);
  return unit ? `${rounded} ${unit}` : rounded;
}

export function CareerSummarySection({ stats }: { stats: PlayerStatisticSet }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Career summary</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {CAREER_IDS.map(({ id, label }) => {
            const r = stats[id];
            return (
              <div
                key={id}
                className="rounded-md border border-border/60 bg-muted/30 p-3"
              >
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  {label}
                </div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  {r ? fmt(r.raw, r.unit) : "—"}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
