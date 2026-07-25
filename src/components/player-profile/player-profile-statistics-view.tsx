// Phase 15A — Canonical Player Profile statistics surface.
//
// Composition-only stateful coordinator. Owns filter state and orchestrates:
//   getPlayerStatisticsDataset  (existing server fn)
//   createPlayerStatisticsEngine (existing engine)
//   CommonStatisticsFilters       (existing filter model)
//   pure projections              (Career/Participation/Match History)
//
// This view is the canonical Player Profile statistics container. Future
// modules (Comparison, Radar, Team integrations, Scouting) must consume this
// same data flow rather than duplicating it.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { createPlayerStatisticsEngine } from "@/lib/player-statistics";
import { getPlayerStatisticsDataset } from "@/lib/player-statistics.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import {
  DEFAULT_FILTERS,
  toPlayerFilters,
  type CommonStatisticsFilters,
} from "@/components/match-statistics/filters";
import { StatisticsFilters } from "@/components/match-statistics/statistics-filters";

import { CareerSummarySection } from "./career-summary-section";
import { ParticipationSummarySection } from "./participation-summary-section";
import { MatchHistoryTable } from "./match-history-table";
import { buildMatchHistory, buildParticipationSummary } from "./projections";

export interface PlayerProfileStatisticsViewProps {
  playerId: string;
}

export function PlayerProfileStatisticsView({
  playerId,
}: PlayerProfileStatisticsViewProps) {
  const [filters, setFilters] = useState<CommonStatisticsFilters>(DEFAULT_FILTERS);

  const datasetQuery = useQuery({
    queryKey: ["player-statistics", "dataset", playerId] as const,
    queryFn: () => getPlayerStatisticsDataset({ data: { playerId } }),
  });

  const seasonsQuery = useQuery({
    queryKey: qk.seasons,
    queryFn: () => listSeasons(),
  });

  const engine = useMemo(
    () => (datasetQuery.data ? createPlayerStatisticsEngine(datasetQuery.data) : null),
    [datasetQuery.data],
  );

  const playerFilters = useMemo(() => toPlayerFilters(filters), [filters]);

  const stats = useMemo(
    () => (engine ? engine.getPlayerStatistics(playerId, playerFilters) : null),
    [engine, playerId, playerFilters],
  );

  const history = useMemo(
    () => (engine ? buildMatchHistory(engine.index, playerId, playerFilters) : []),
    [engine, playerId, playerFilters],
  );

  const summary = useMemo(() => buildParticipationSummary(history), [history]);

  const seasonOptions = useMemo(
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

  return (
    <div className="flex flex-col gap-6">
      <StatisticsFilters
        seasons={seasonOptions}
        value={filters}
        onChange={setFilters}
      />

      {stats && <CareerSummarySection stats={stats} />}
      <ParticipationSummarySection summary={summary} />
      <MatchHistoryTable rows={history} />
    </div>
  );
}
