// Presentation-only grid of statistic cards. Stateless.

import type { StatisticResult } from "@/lib/player-statistics";
import { StatisticsCard } from "./statistics-card";

export interface StatisticsGridProps {
  results: StatisticResult[];
}

export function StatisticsGrid({ results }: StatisticsGridProps) {
  if (results.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No statistics available.</p>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {results.map((r) => (
        <StatisticsCard
          key={r.id}
          label={r.label}
          raw={r.raw}
          per90={r.per90}
          unit={r.unit}
        />
      ))}
    </div>
  );
}
