// Stateful container for the Player Comparison view.
//
// Responsibilities:
//   - Own selection state (playerA, playerB) and shared filter state.
//   - Fetch each player's dataset via getPlayerStatisticsDataset.
//   - Run the pure Player Statistics Engine per player.
//   - Hand the two PlayerStatisticSets to the Player Comparison Engine.
//   - Render the stateless ComparisonTable and reused StatisticsFilterBar.
//
// No calculations live here; every number comes from the engines.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  createPlayerStatisticsEngine,
  type StatisticFilters,
} from "@/lib/player-statistics";
import { getPlayerStatisticsDataset } from "@/lib/player-statistics.functions";
import { comparePlayers } from "@/lib/player-comparison";
import { listPlayers } from "@/lib/players.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import {
  StatisticsFilterBar,
  type FilterSeasonOption,
} from "@/components/player-statistics/statistics-filter-bar";

import { PlayerPicker, type PlayerPickerOption } from "./player-picker";
import { ComparisonTable } from "./comparison-table";
import { buildRadarDataset } from "@/lib/player-radar";
import { RadarChart } from "@/components/player-radar/radar-chart";


export function PlayerComparisonView() {
  const [playerA, setPlayerA] = useState<string | null>(null);
  const [playerB, setPlayerB] = useState<string | null>(null);
  const [filters, setFilters] = useState<StatisticFilters>({});

  const playersQuery = useQuery({
    queryKey: ["players", "compare-picker"] as const,
    queryFn: () => listPlayers({ data: { pageSize: 100 } }),
  });

  const seasonsQuery = useQuery({
    queryKey: qk.seasons,
    queryFn: () => listSeasons(),
  });

  const datasetAQuery = useQuery({
    queryKey: ["player-statistics", "dataset", playerA] as const,
    queryFn: () => getPlayerStatisticsDataset({ data: { playerId: playerA! } }),
    enabled: !!playerA,
  });

  const datasetBQuery = useQuery({
    queryKey: ["player-statistics", "dataset", playerB] as const,
    queryFn: () => getPlayerStatisticsDataset({ data: { playerId: playerB! } }),
    enabled: !!playerB,
  });

  const statsA = useMemo(() => {
    if (!datasetAQuery.data || !playerA) return null;
    return createPlayerStatisticsEngine(datasetAQuery.data).getPlayerStatistics(playerA, filters);
  }, [datasetAQuery.data, playerA, filters]);

  const statsB = useMemo(() => {
    if (!datasetBQuery.data || !playerB) return null;
    return createPlayerStatisticsEngine(datasetBQuery.data).getPlayerStatistics(playerB, filters);
  }, [datasetBQuery.data, playerB, filters]);

  const comparison = useMemo(() => {
    if (!statsA || !statsB || !playerA || !playerB) return null;
    return comparePlayers({
      a: { playerId: playerA, stats: statsA },
      b: { playerId: playerB, stats: statsB },
    });
  }, [statsA, statsB, playerA, playerB]);

  const playerOptions: PlayerPickerOption[] = useMemo(
    () =>
      (playersQuery.data?.rows ?? []).map((p) => ({
        id: p.id,
        name: p.display_name || p.full_name || `${p.first_name} ${p.last_name}`,
      })),
    [playersQuery.data],
  );

  const seasonOptions: FilterSeasonOption[] = useMemo(
    () => (seasonsQuery.data ?? []).map((s) => ({ id: s.id, name: s.name })),
    [seasonsQuery.data],
  );

  const nameOf = (id: string | null) =>
    playerOptions.find((o) => o.id === id)?.name ?? "Player";

  if (playersQuery.isLoading) return <LoadingRows rows={3} />;
  if (playersQuery.error) {
    return (
      <ErrorState
        message={(playersQuery.error as Error).message}
        reset={() => playersQuery.refetch()}
      />
    );
  }

  const bothDatasetsLoading =
    (!!playerA && datasetAQuery.isLoading) || (!!playerB && datasetBQuery.isLoading);
  const datasetError = datasetAQuery.error || datasetBQuery.error;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-3 rounded-md border border-border/60 bg-muted/30 p-3">
        <PlayerPicker
          label="Player A"
          options={playerOptions}
          value={playerA}
          onChange={setPlayerA}
          disabledId={playerB}
        />
        <PlayerPicker
          label="Player B"
          options={playerOptions}
          value={playerB}
          onChange={setPlayerB}
          disabledId={playerA}
        />
      </div>

      <StatisticsFilterBar seasons={seasonOptions} value={filters} onChange={setFilters} />

      {!playerA || !playerB ? (
        <p className="text-sm text-muted-foreground">
          Select two players to view a side-by-side comparison.
        </p>
      ) : bothDatasetsLoading ? (
        <LoadingRows rows={6} />
      ) : datasetError ? (
        <ErrorState
          message={(datasetError as Error).message}
          reset={() => {
            void datasetAQuery.refetch();
            void datasetBQuery.refetch();
          }}
        />
      ) : comparison ? (
        <>
          <RadarChart
            data={buildRadarDataset({ comparison })}
            aLabel={nameOf(playerA)}
            bLabel={nameOf(playerB)}
          />
          <ComparisonTable
            result={comparison}
            aLabel={nameOf(playerA)}
            bLabel={nameOf(playerB)}
          />
        </>
      ) : null}
    </div>
  );
}
