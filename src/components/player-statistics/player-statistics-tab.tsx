// Container for the Statistics tab. Owns tab-local filter state, calls the
// Player Statistics Engine, and delegates rendering to stateless sections.
//
// This component is intentionally the single stateful surface for the tab;
// every child under `src/components/player-statistics/*` is presentation-only.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  createPlayerStatisticsEngine,
  type StatisticFilters,
} from "@/lib/player-statistics";
import { getPlayerStatisticsDataset } from "@/lib/player-statistics.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";

import {
  StatisticsFilterBar,
  type FilterSeasonOption,
} from "./statistics-filter-bar";
import { ParticipationSection } from "./participation-section";
import { OutputSection } from "./output-section";
import { RatingsSection } from "./ratings-section";

export interface PlayerStatisticsTabProps {
  playerId: string;
}

export function PlayerStatisticsTab({ playerId }: PlayerStatisticsTabProps) {
  const [filters, setFilters] = useState<StatisticFilters>({});

  const datasetQuery = useQuery({
    queryKey: ["player-statistics", "dataset", playerId] as const,
    queryFn: () => getPlayerStatisticsDataset({ data: { playerId } }),
  });

  const seasonsQuery = useQuery({
    queryKey: qk.seasons,
    queryFn: () => listSeasons(),
  });

  const engine = useMemo(() => {
    if (!datasetQuery.data) return null;
    return createPlayerStatisticsEngine(datasetQuery.data);
  }, [datasetQuery.data]);

  const stats = useMemo(
    () => (engine ? engine.getPlayerStatistics(playerId, filters) : null),
    [engine, playerId, filters],
  );

  const seasonOptions: FilterSeasonOption[] = useMemo(
    () => (seasonsQuery.data ?? []).map((s) => ({ id: s.id, name: s.name })),
    [seasonsQuery.data],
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
      <StatisticsFilterBar
        seasons={seasonOptions}
        value={filters}
        onChange={setFilters}
      />

      {stats && engine && (
        <>
          <ParticipationSection stats={stats} />
          <RatingsSection engine={engine} playerId={playerId} filters={filters} />
          <OutputSection stats={stats} />
        </>
      )}
    </div>
  );
}
