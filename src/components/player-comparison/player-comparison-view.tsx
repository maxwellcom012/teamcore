// Stateful container for the Player Comparison view (2–4 players).
//
// Responsibilities:
//   - Manage the selection of 2–4 players and shared statistics filters.
//   - Fetch each selected player's dataset via getPlayerStatisticsDataset.
//   - Run the pure Player Statistics Engine per player.
//   - Hand the resulting PlayerStatisticSets to the multi-comparison engine.
//   - Render category-grouped MultiComparisonTable views.
//
// No calculations live here; every number comes from the existing engines.
// No radar, no charts — comparison tables only, per Phase 14C requirements.

import { useMemo, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";

import {
  createPlayerStatisticsEngine,
  type PlayerStatisticSet,
  type StatisticCategory,
  type StatisticFilters,
} from "@/lib/player-statistics";
import { getPlayerStatisticsDataset } from "@/lib/player-statistics.functions";
import { comparePlayersMulti } from "@/lib/player-comparison";
import { listPlayers } from "@/lib/players.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import {
  StatisticsFilterBar,
  type FilterSeasonOption,
} from "@/components/player-statistics/statistics-filter-bar";

import { PlayerPicker, type PlayerPickerOption } from "./player-picker";
import { MultiComparisonTable } from "./multi-comparison-table";

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

export interface PlayerComparisonViewProps {
  /** Optional initial selection (up to 4 ids). Extra ids are trimmed. */
  initialPlayerIds?: string[];
}

// Ordered category sections. "Passing" is the display name for the
// engine's "creation" category. Goalkeeping renders only when calculators
// exist for that category (empty otherwise, no placeholder rows).
const SECTIONS: Array<{ key: StatisticCategory; title: string }> = [
  { key: "participation", title: "Participation" },
  { key: "attacking", title: "Attacking" },
  { key: "creation", title: "Passing & Creation" },
  { key: "defensive", title: "Defensive" },
  { key: "discipline", title: "Discipline" },
  { key: "other", title: "Other" },
];

// Career Summary highlights — the four headline stats that surface first.
const CAREER_SUMMARY_IDS = [
  "matches_played",
  "minutes_played",
  "goals",
  "assists",
];

function statisticIdsInCategory(
  sets: (PlayerStatisticSet | null)[],
  category: StatisticCategory,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of sets) {
    if (!s) continue;
    for (const [id, r] of Object.entries(s)) {
      if (r.category === category && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  return out;
}

export function PlayerComparisonView({
  initialPlayerIds = [],
}: PlayerComparisonViewProps = {}) {
  const [slots, setSlots] = useState<(string | null)[]>(() => {
    const seed = initialPlayerIds.filter(Boolean).slice(0, MAX_PLAYERS);
    while (seed.length < MIN_PLAYERS) seed.push(null as unknown as string);
    return seed as (string | null)[];
  });
  const [filters, setFilters] = useState<StatisticFilters>({});

  const playersQuery = useQuery({
    queryKey: ["players", "compare-picker"] as const,
    queryFn: () => listPlayers({ data: { pageSize: 200 } }),
  });

  const seasonsQuery = useQuery({
    queryKey: qk.seasons,
    queryFn: () => listSeasons(),
  });

  const activeIds = slots.filter((id): id is string => !!id);

  const datasetQueries = useQueries({
    queries: activeIds.map((playerId) => ({
      queryKey: ["player-statistics", "dataset", playerId] as const,
      queryFn: () => getPlayerStatisticsDataset({ data: { playerId } }),
    })),
  });

  const statsByPlayer = useMemo(() => {
    const map: Record<string, PlayerStatisticSet | null> = {};
    activeIds.forEach((pid, i) => {
      const q = datasetQueries[i];
      if (q?.data) {
        map[pid] = createPlayerStatisticsEngine(q.data).getPlayerStatistics(
          pid,
          filters,
        );
      } else {
        map[pid] = null;
      }
    });
    return map;
    // datasetQueries identity changes each render; depend on stable signals.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeIds.join("|"),
    filters,
    datasetQueries.map((q) => (q.data ? "ok" : q.isLoading ? "l" : "n")).join("|"),
  ]);

  const comparison = useMemo(() => {
    const ready = activeIds
      .map((pid) => ({ playerId: pid, stats: statsByPlayer[pid] }))
      .filter(
        (p): p is { playerId: string; stats: PlayerStatisticSet } =>
          !!p.stats,
      );
    if (ready.length < MIN_PLAYERS) return null;
    return comparePlayersMulti({ players: ready });
  }, [activeIds, statsByPlayer]);

  const playerOptions: PlayerPickerOption[] = useMemo(
    () =>
      (playersQuery.data?.rows ?? []).map((p) => ({
        id: p.id,
        name:
          p.display_name ||
          p.full_name ||
          `${p.first_name} ${p.last_name}`.trim() ||
          "Player",
      })),
    [playersQuery.data],
  );

  const seasonOptions: FilterSeasonOption[] = useMemo(
    () => (seasonsQuery.data ?? []).map((s) => ({ id: s.id, name: s.name })),
    [seasonsQuery.data],
  );

  const nameOf = (id: string | null) =>
    playerOptions.find((o) => o.id === id)?.name ?? "Player";

  const setSlot = (idx: number, value: string | null) =>
    setSlots((prev) => {
      const next = [...prev];
      next[idx] = value;
      return next;
    });

  const addSlot = () =>
    setSlots((prev) => (prev.length >= MAX_PLAYERS ? prev : [...prev, null]));

  const removeSlot = (idx: number) =>
    setSlots((prev) => {
      if (prev.length <= MIN_PLAYERS) return prev;
      const next = prev.filter((_, i) => i !== idx);
      return next;
    });

  if (playersQuery.isLoading) return <LoadingRows rows={3} />;
  if (playersQuery.error) {
    return (
      <ErrorState
        message={(playersQuery.error as Error).message}
        reset={() => playersQuery.refetch()}
      />
    );
  }

  const anyDatasetLoading = datasetQueries.some((q) => q.isLoading);
  const datasetError = datasetQueries.find((q) => q.error)?.error as
    | Error
    | undefined;

  const playerLabels = activeIds.map((id) => nameOf(id));

  const readyStats = activeIds.map((id) => statsByPlayer[id]);
  const summaryIds = CAREER_SUMMARY_IDS.filter((id) =>
    readyStats.some((s) => s && s[id] !== undefined),
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 rounded-md border border-border/60 bg-muted/30 p-3">
        <div className="flex flex-wrap items-end gap-3">
          {slots.map((val, i) => {
            const disabledIds = slots.filter((s, j) => j !== i && !!s) as string[];
            return (
              <div key={i} className="flex items-end gap-1">
                <PlayerPicker
                  label={`Player ${i + 1}`}
                  options={playerOptions}
                  value={val}
                  onChange={(id) => setSlot(i, id)}
                  disabledId={null}
                  placeholder="Select a player"
                  excludeIds={disabledIds}
                />
                {slots.length > MIN_PLAYERS && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9"
                    onClick={() => removeSlot(i)}
                    aria-label={`Remove player ${i + 1}`}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            );
          })}
          {slots.length < MAX_PLAYERS && (
            <Button variant="outline" size="sm" onClick={addSlot}>
              + Add player
            </Button>
          )}
        </div>
      </div>

      <StatisticsFilterBar
        seasons={seasonOptions}
        value={filters}
        onChange={setFilters}
      />

      {activeIds.length < MIN_PLAYERS ? (
        <p className="text-sm text-muted-foreground">
          Select at least {MIN_PLAYERS} players to view a side-by-side comparison.
        </p>
      ) : anyDatasetLoading ? (
        <LoadingRows rows={6} />
      ) : datasetError ? (
        <ErrorState
          message={datasetError.message}
          reset={() => datasetQueries.forEach((q) => void q.refetch())}
        />
      ) : comparison ? (
        <div className="flex flex-col gap-6">
          {summaryIds.length > 0 && (
            <MultiComparisonTable
              title="Career Summary"
              result={comparison}
              playerLabels={playerLabels}
              statisticIds={summaryIds}
            />
          )}
          {SECTIONS.map((sec) => {
            const ids = statisticIdsInCategory(readyStats, sec.key);
            if (ids.length === 0) return null;
            return (
              <MultiComparisonTable
                key={sec.key}
                title={sec.title}
                result={comparison}
                playerLabels={playerLabels}
                statisticIds={ids}
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
