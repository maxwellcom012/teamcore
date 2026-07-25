// Container for the Match Statistics Center. This is the single stateful
// surface: it owns filter state, current tab, and sort state; calls the
// Team + Player Statistics Engines; and delegates rendering to stateless
// components under src/components/match-statistics/*.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { createTeamStatisticsEngine } from "@/lib/team-statistics";
import { createPlayerStatisticsEngine } from "@/lib/player-statistics";
import { getTeamStatisticsDataset } from "@/lib/team-statistics.functions";
import { getSquadStatisticsDataset } from "@/lib/match-statistics.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";

import {
  DEFAULT_FILTERS,
  toPlayerFilters,
  toTeamFilters,
  type CommonStatisticsFilters,
} from "./filters";
import { StatisticsFilters, type StatisticsFilterSeasonOption } from "./statistics-filters";
import { StatisticsTabs, type StatisticsTabKey } from "./statistics-tabs";
import { StatisticsToolbar } from "./statistics-toolbar";
import { TeamStatisticsSummary } from "./team-statistics-summary";
import {
  PlayerStatisticsTable,
  type PlayerStatisticsColumnKey,
  type PlayerStatisticsRow,
  type SortDirection,
} from "./player-statistics-table";

function compareRows(
  a: PlayerStatisticsRow,
  b: PlayerStatisticsRow,
  key: PlayerStatisticsColumnKey,
  dir: SortDirection,
): number {
  const av = a[key];
  const bv = b[key];
  let cmp: number;
  if (av == null && bv == null) cmp = 0;
  else if (av == null) cmp = 1;
  else if (bv == null) cmp = -1;
  else if (typeof av === "number" && typeof bv === "number") cmp = av - bv;
  else cmp = String(av).localeCompare(String(bv));
  return dir === "asc" ? cmp : -cmp;
}

export function StatisticsPage() {
  const [filters, setFilters] = useState<CommonStatisticsFilters>({ ...DEFAULT_FILTERS });
  const [tab, setTab] = useState<StatisticsTabKey>("team");
  const [sortKey, setSortKey] = useState<PlayerStatisticsColumnKey>("minutes");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  const teamQuery = useQuery({
    queryKey: ["match-statistics", "team-dataset"] as const,
    queryFn: () => getTeamStatisticsDataset(),
  });
  const squadQuery = useQuery({
    queryKey: ["match-statistics", "squad-dataset"] as const,
    queryFn: () => getSquadStatisticsDataset(),
  });
  const seasonsQuery = useQuery({
    queryKey: qk.seasons,
    queryFn: () => listSeasons(),
  });

  const teamEngine = useMemo(
    () => (teamQuery.data ? createTeamStatisticsEngine(teamQuery.data) : null),
    [teamQuery.data],
  );
  const playerEngine = useMemo(
    () => (squadQuery.data ? createPlayerStatisticsEngine(squadQuery.data.dataset) : null),
    [squadQuery.data],
  );

  const teamStats = useMemo(
    () => (teamEngine ? teamEngine.getTeamStatistics(toTeamFilters(filters)) : null),
    [teamEngine, filters],
  );

  const playerRows: PlayerStatisticsRow[] = useMemo(() => {
    if (!playerEngine || !squadQuery.data) return [];
    const squad = playerEngine.getSquadStatistics(toPlayerFilters(filters));
    const directory = new Map(squadQuery.data.players.map((p) => [p.id, p]));
    const rows: PlayerStatisticsRow[] = [];
    for (const [playerId, stats] of Object.entries(squad)) {
      const meta = directory.get(playerId);
      rows.push({
        player_id: playerId,
        player: meta?.display_name ?? "Unknown",
        position: meta?.primary_position ?? null,
        matches: stats.matches_played?.raw ?? 0,
        starts: stats.starts?.raw ?? 0,
        minutes: stats.minutes_played?.raw ?? 0,
        goals: stats.goals?.raw ?? 0,
        assists: stats.assists?.raw ?? 0,
        yellow_cards: stats.yellow_cards?.raw ?? 0,
        red_cards: stats.red_cards?.raw ?? 0,
        minutes_per_match: stats.minutes_per_match?.raw ?? null,
      });
    }
    rows.sort((a, b) => compareRows(a, b, sortKey, sortDirection));
    return rows;
  }, [playerEngine, squadQuery.data, filters, sortKey, sortDirection]);

  const seasonOptions: StatisticsFilterSeasonOption[] = useMemo(
    () => (seasonsQuery.data ?? []).map((s) => ({ id: s.id, name: s.name })),
    [seasonsQuery.data],
  );

  const isLoading = teamQuery.isLoading || squadQuery.isLoading;
  const error = teamQuery.error ?? squadQuery.error;

  if (isLoading) return <LoadingRows rows={6} />;
  if (error) {
    return (
      <ErrorState
        message={(error as Error).message}
        reset={() => {
          teamQuery.refetch();
          squadQuery.refetch();
        }}
      />
    );
  }

  const handleSort = (key: PlayerStatisticsColumnKey) => {
    if (key === sortKey) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection(key === "player" || key === "position" ? "asc" : "desc");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <StatisticsToolbar
        filters={
          <StatisticsFilters seasons={seasonOptions} value={filters} onChange={setFilters} />
        }
        tabs={<StatisticsTabs value={tab} onChange={setTab} />}
      />

      {tab === "team" && teamStats && <TeamStatisticsSummary stats={teamStats} />}
      {tab === "player" && (
        <PlayerStatisticsTable
          rows={playerRows}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSort={handleSort}
        />
      )}
    </div>
  );
}
