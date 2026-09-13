// Container for the Team Profile Statistics view. Owns local filter state,
// calls the Team Statistics Engine, and delegates rendering to stateless
// sections. Every child under `src/components/team-statistics/*` is
// presentation-only.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  createTeamStatisticsEngine,
  type TeamStatisticFilters,
} from "@/lib/team-statistics";
import { getTeamStatisticsDataset } from "@/lib/team-statistics.functions";
import { qk } from "@/lib/query-keys";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";

import {
  TeamStatisticsFilterBar,
  type TeamFilterSeasonOption,
} from "./team-statistics-filter-bar";
import { ParticipationSection } from "./participation-section";
import { ScoringSection } from "./scoring-section";

import { ActionsSection } from "./actions-section";
import { useTeamFilters } from "@/lib/team-filters";
import { TeamGlobalFilterBar } from "@/components/team-profile/team-filter-bar";

export function TeamStatisticsTab({ showFilterBar = true }: { showFilterBar?: boolean } = {}) {
  const { filters } = useTeamFilters();

  const datasetQuery = useQuery({
    queryKey: ["team-statistics", "dataset"] as const,
    queryFn: () => getTeamStatisticsDataset(),
  });


  const engine = useMemo(() => {
    if (!datasetQuery.data) return null;
    return createTeamStatisticsEngine(datasetQuery.data);
  }, [datasetQuery.data]);

  const stats = useMemo(
    () => (engine ? engine.getTeamStatistics(filters) : null),
    [engine, filters],
  );


  if (datasetQuery.isLoading) return <LoadingRows rows={4} />;
  if (datasetQuery.error) {
    return (
      <ErrorState
        message={(datasetQuery.error as Error).message}
        reset={() => datasetQuery.refetch()}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {showFilterBar && <TeamGlobalFilterBar />}

      {stats && (
        <>
          <ParticipationSection stats={stats} />
          <ScoringSection stats={stats} />
          <ActionsSection stats={stats} />
        </>
      )}
    </div>
  );
}
