// Team Statistics Dashboard. Single stateful surface for the /matches/
// statistics/team route.
//
// Pipeline:
//   dataset  ← getTeamStatisticsDataset() [useQuery]
//   engine   ← createTeamStatisticsEngine(dataset)   [useMemo on dataset]
//   stats    ← engine.getTeamStatistics(filters)      [useMemo on filters]
//
// Sorting and table layout are local to each TeamStatisticsTable and never
// trigger a re-run of the engine.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3 } from "lucide-react";

import {
  createTeamStatisticsEngine,
  type TeamStatisticFilters,
  type TeamStatisticResult,
  type TeamStatisticSet,
} from "@/lib/team-statistics";
import { getTeamStatisticsDataset } from "@/lib/team-statistics.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { EmptyState } from "@/components/common/empty-state";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";

import {
  TeamStatisticsFilterBar,
  type TeamFilterSeasonOption,
} from "./team-statistics-filter-bar";
import { TeamStatisticsSection } from "./team-statistics-section";
import { TeamStatisticsHeroCards } from "./team-statistics-hero-cards";
import { TeamStatisticsTable } from "./team-statistics-table";

// Section order and category → section mapping. Any statistic whose category
// is not covered here falls through to the "Other" section — so newly
// registered calculators surface automatically.
const SECTIONS: Array<{ key: string; title: string; categories: string[] }> = [
  { key: "results", title: "Results", categories: ["participation"] },
  { key: "scoring", title: "Scoring", categories: ["scoring"] },
  { key: "possession", title: "Possession", categories: ["possession"] },
  { key: "passing", title: "Passing", categories: ["passing", "creation"] },
  { key: "attacking", title: "Attacking", categories: ["attacking"] },
  { key: "defensive", title: "Defensive", categories: ["defensive"] },
  { key: "set_piece", title: "Set Pieces", categories: ["set_piece"] },
  { key: "goalkeeping", title: "Goalkeeping", categories: ["goalkeeping"] },
];

// Presentation-only exclusions. The calculations remain available to other
// consumers, but these rows are misleading or duplicate a component beside it.
const HIDDEN_TABLE_METRICS = new Set([
  "xg_against",
  "defensive_actions",
  "goals_scored_from_shots",
]);

function groupByCategory(
  stats: TeamStatisticSet,
): Record<string, TeamStatisticResult[]> {
  const out: Record<string, TeamStatisticResult[]> = {};
  for (const r of Object.values(stats)) {
    if (HIDDEN_TABLE_METRICS.has(r.id)) continue;
    const list = out[r.category] ?? [];
    list.push(r);
    out[r.category] = list;
  }
  return out;
}

export function TeamStatisticsDashboard() {
  const [filters, setFilters] = useState<TeamStatisticFilters>({});

  const datasetQuery = useQuery({
    queryKey: ["team-statistics", "dataset"] as const,
    queryFn: () => getTeamStatisticsDataset(),
    staleTime: 5 * 60_000,
  });

  const seasonsQuery = useQuery({
    queryKey: qk.seasons,
    queryFn: () => listSeasons(),
  });

  // Executes exactly once per dataset. Filters and sort state do not
  // recreate the engine.
  const engine = useMemo(
    () => (datasetQuery.data ? createTeamStatisticsEngine(datasetQuery.data) : null),
    [datasetQuery.data],
  );

  // Recomputes only when filters or the engine change.
  const stats = useMemo(
    () => (engine ? engine.getTeamStatistics(filters) : null),
    [engine, filters],
  );

  const seasonOptions: TeamFilterSeasonOption[] = useMemo(
    () => (seasonsQuery.data ?? []).map((s) => ({ id: s.id, name: s.name })),
    [seasonsQuery.data],
  );

  if (datasetQuery.isLoading) return <LoadingRows rows={6} />;
  if (datasetQuery.error) {
    return (
      <ErrorState
        message={(datasetQuery.error as Error).message}
        reset={() => datasetQuery.refetch()}
      />
    );
  }
  if (!stats) return null;

  const byCategory = groupByCategory(stats);

  // Everything not covered by the fixed sections lands here so new
  // calculators appear automatically.
  const coveredCategories = new Set(SECTIONS.flatMap((s) => s.categories));
  const otherResults: TeamStatisticResult[] = [];
  for (const [cat, results] of Object.entries(byCategory)) {
    if (!coveredCategories.has(cat)) otherResults.push(...results);
  }

  const matchesCount = stats.matches?.raw ?? 0;
  const isEmpty = matchesCount === 0;

  return (
    <div className="flex flex-col gap-6">
      <TeamStatisticsFilterBar
        seasons={seasonOptions}
        value={filters}
        onChange={setFilters}
      />

      {isEmpty ? (
        <EmptyState
          icon={BarChart3}
          title="No matches match these filters"
          description="Adjust the season, competition, venue, or date range to see team statistics."
        />
      ) : (
        <>
          <TeamStatisticsHeroCards stats={stats} />

          {SECTIONS.map((section) => {
            const results: TeamStatisticResult[] = [];
            for (const cat of section.categories) {
              if (byCategory[cat]) results.push(...byCategory[cat]);
            }
            if (results.length === 0) return null;
            return (
              <TeamStatisticsSection key={section.key} title={section.title}>
                <TeamStatisticsTable results={results} />
              </TeamStatisticsSection>
            );
          })}

          {otherResults.length > 0 && (
            <TeamStatisticsSection title="Other">
              <TeamStatisticsTable results={otherResults} />
            </TeamStatisticsSection>
          )}
        </>
      )}
    </div>
  );
}
