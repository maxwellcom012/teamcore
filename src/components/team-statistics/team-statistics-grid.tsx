// Presentation-only grid of team statistic cards. Stateless.

import type { TeamStatisticResult } from "@/lib/team-statistics";
import { TeamStatisticsCard } from "./team-statistics-card";

export interface TeamStatisticsGridProps {
  results: TeamStatisticResult[];
}

export function TeamStatisticsGrid({ results }: TeamStatisticsGridProps) {
  if (results.length === 0) {
    return <p className="text-sm text-muted-foreground">No statistics available.</p>;
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {results.map((r) => (
        <TeamStatisticsCard
          key={r.id}
          label={r.label}
          raw={r.raw}
          perMatch={r.perMatch}
          unit={r.unit}
        />
      ))}
    </div>
  );
}
