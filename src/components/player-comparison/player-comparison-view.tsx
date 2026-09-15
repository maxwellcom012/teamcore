// Stateful container for the Player Comparison view (2–4 players).
//
// Responsibilities:
//   - Manage the selection of 2–4 players and shared statistics filters.
//   - Sync the selection to the URL (?players=id,id,...).
//   - Fetch each selected player's dataset once via getPlayerStatisticsDataset.
//   - Run the pure Player Statistics Engine per player.
//   - Hand the resulting PlayerStatisticSets to the multi-comparison engine.
//   - Render category-grouped MultiComparisonTable views with rank-based
//     highlighting (best / second / worst / tie), a shared sort toolbar,
//     and a position-mismatch advisory.
//
// No calculations live here; every number comes from the existing engines.

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { AlertTriangle, X } from "lucide-react";

import {
  createPlayerStatisticsEngine,
  type PlayerStatisticSet,
  type StatisticCategory,
  type StatisticFilters,
} from "@/lib/player-statistics";
import { getPlayerStatisticsDataset } from "@/lib/player-statistics.functions";
import {
  comparePlayersMulti,
  hasPositionMismatch,
  positionGroup,
} from "@/lib/player-comparison";
import { listPlayers } from "@/lib/players.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { useClubBranding } from "@/hooks/use-club-branding";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  StatisticsFilterBar,
  type FilterSeasonOption,
} from "@/components/player-statistics/statistics-filter-bar";

import {
  GroupedPlayerPicker,
  type GroupedPlayerOption,
} from "./grouped-player-picker";
import {
  MultiComparisonTable,
  type ComparisonSortMode,
} from "./multi-comparison-table";
import { ComparisonProgressionSection } from "./comparison-progression-section";
import { radarFromPlayerComparison, pickTemplateForPositions } from "@/lib/radar";
import { RadarView } from "@/components/radar";

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

export interface PlayerComparisonViewProps {
  initialPlayerIds?: string[];
}

// Ordered category sections. "creation" is displayed as "Passing & Creation".
const SECTIONS: Array<{ key: StatisticCategory; title: string }> = [
  { key: "participation", title: "Participation" },
  { key: "attacking", title: "Attacking" },
  { key: "creation", title: "Passing & Creation" },
  { key: "defensive", title: "Defensive" },
  { key: "goalkeeping" as StatisticCategory, title: "Goalkeeping" },
  { key: "other", title: "Other" },
];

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

// Sort toolbar options — resolve to a ComparisonSortMode + direction below.
type SortOption =
  | "label-asc"
  | "label-desc"
  | `raw-hi-${number}`
  | `raw-lo-${number}`
  | `per90-hi-${number}`
  | `per90-lo-${number}`;

function resolveSort(
  opt: SortOption,
): { sort: ComparisonSortMode; dir: "asc" | "desc" } {
  if (opt === "label-asc") return { sort: { kind: "label" }, dir: "asc" };
  if (opt === "label-desc") return { sort: { kind: "label" }, dir: "desc" };
  const [kind, direction, idxStr] = opt.split("-");
  const playerIndex = Number(idxStr);
  const dir: "asc" | "desc" = direction === "hi" ? "desc" : "asc";
  return {
    sort: { kind: kind as "raw" | "per90", playerIndex },
    dir,
  };
}

export function PlayerComparisonView({
  initialPlayerIds = [],
}: PlayerComparisonViewProps = {}) {
  const navigate = useNavigate();

  const [slots, setSlots] = useState<(string | null)[]>(() => {
    const seed = initialPlayerIds.filter(Boolean).slice(0, MAX_PLAYERS);
    while (seed.length < MIN_PLAYERS) seed.push(null as unknown as string);
    return seed as (string | null)[];
  });
  const [filters, setFilters] = useState<StatisticFilters>({});
  const [sortOption, setSortOption] = useState<SortOption>("label-asc");
  const [viewMode, setViewMode] = useState<"bars" | "table">("bars");
  const [barMode, setBarMode] = useState<"raw" | "per90">("per90");

  const playersQuery = useQuery({
    queryKey: ["players", "compare-picker"] as const,
    queryFn: () => listPlayers({ data: { pageSize: 200 } }),
  });

  const seasonsQuery = useQuery({
    queryKey: qk.seasons,
    queryFn: () => listSeasons(),
  });

  const branding = useClubBranding();
  const teamName = branding.name || null;

  const activeIds = slots.filter((id): id is string => !!id);
  const activeKey = activeIds.join(",");

  // Keep the URL in sync so refresh + share preserve the selection.
  useEffect(() => {
    void navigate({
      to: "/players/compare",
      search: activeKey ? { players: activeKey } : {},
      replace: true,
    });
  }, [activeKey, navigate]);

  const datasetQueries = useQueries({
    queries: activeIds.map((playerId) => ({
      queryKey: ["player-statistics", "dataset", playerId] as const,
      queryFn: () => getPlayerStatisticsDataset({ data: { playerId } }),
      staleTime: 5 * 60_000,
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeKey,
    filters,
    datasetQueries.map((q) => (q.data ? "ok" : q.isLoading ? "l" : "n")).join("|"),
  ]);

  const comparison = useMemo(() => {
    const ready = activeIds
      .map((pid) => ({ playerId: pid, stats: statsByPlayer[pid] }))
      .filter(
        (p): p is { playerId: string; stats: PlayerStatisticSet } => !!p.stats,
      );
    if (ready.length < MIN_PLAYERS) return null;
    return comparePlayersMulti({ players: ready });
  }, [activeIds, statsByPlayer]);

  const playerOptions: GroupedPlayerOption[] = useMemo(
    () =>
      (playersQuery.data?.rows ?? []).map((p) => ({
        id: p.id,
        name:
          p.display_name ||
          p.full_name ||
          `${p.first_name} ${p.last_name}`.trim() ||
          "Player",
        position: p.primary_position ?? null,
        team: teamName,
      })),
    [playersQuery.data, teamName],
  );

  const seasonOptions: FilterSeasonOption[] = useMemo(
    () => (seasonsQuery.data ?? []).map((s) => ({ id: s.id, name: s.name })),
    [seasonsQuery.data],
  );

  const optionById = (id: string | null) =>
    id ? playerOptions.find((o) => o.id === id) ?? null : null;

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
      return prev.filter((_, i) => i !== idx);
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

  const playerLabels = activeIds.map((id) => {
    const o = optionById(id);
    if (!o) return "Player";
    const meta = [o.position, o.team].filter(Boolean).join(" • ");
    return meta ? `${o.name} — ${meta}` : o.name;
  });
  const activePositions = activeIds.map((id) => optionById(id)?.position ?? null);
  const positionMismatch =
    activeIds.length >= MIN_PLAYERS && hasPositionMismatch(activePositions);
  const anyGoalkeeper = activePositions.some(
    (p) => positionGroup(p) === "goalkeepers",
  );

  const readyStats = activeIds.map((id) => statsByPlayer[id]);
  const summaryIds = CAREER_SUMMARY_IDS.filter((id) =>
    readyStats.some((s) => s && s[id] !== undefined),
  );

  const { sort: sortMode, dir: sortDir } = resolveSort(sortOption);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 rounded-md border border-border/60 bg-muted/30 p-3">
        <div className="flex flex-wrap items-end gap-3">
          {slots.map((val, i) => {
            const excludeIds = slots.filter((s, j) => j !== i && !!s) as string[];
            return (
              <div key={i} className="flex items-end gap-1">
                <GroupedPlayerPicker
                  label={`Player ${i + 1}`}
                  options={playerOptions}
                  value={val}
                  onChange={(id) => setSlot(i, id)}
                  excludeIds={excludeIds}
                  placeholder="Select a player"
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

      {positionMismatch && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Positions differ</AlertTitle>
          <AlertDescription>
            Players are from different positions. Comparison may not be
            meaningful — some metrics are inherently role-dependent.
          </AlertDescription>
        </Alert>
      )}

      {activeIds.length >= MIN_PLAYERS && comparison ? (
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wider text-muted-foreground">
              View
            </span>
            <div className="inline-flex rounded-md border border-border/60 bg-muted/40 p-0.5">
              <Button
                size="sm"
                variant={viewMode === "bars" ? "default" : "ghost"}
                className="h-8"
                onClick={() => setViewMode("bars")}
              >
                Bars
              </Button>
              <Button
                size="sm"
                variant={viewMode === "table" ? "default" : "ghost"}
                className="h-8"
                onClick={() => setViewMode("table")}
              >
                Table
              </Button>
            </div>
          </div>

          {viewMode === "bars" ? (
            <div className="flex flex-col gap-1">
              <span className="text-xs uppercase tracking-wider text-muted-foreground">
                Values
              </span>
              <div className="inline-flex rounded-md border border-border/60 bg-muted/40 p-0.5">
                <Button
                  size="sm"
                  variant={barMode === "raw" ? "default" : "ghost"}
                  className="h-8"
                  onClick={() => setBarMode("raw")}
                >
                  Total
                </Button>
                <Button
                  size="sm"
                  variant={barMode === "per90" ? "default" : "ghost"}
                  className="h-8"
                  onClick={() => setBarMode("per90")}
                >
                  per 90
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wider text-muted-foreground">
              Sort by
            </span>
            <Select
              value={sortOption}
              onValueChange={(v) => setSortOption(v as SortOption)}
            >
              <SelectTrigger className="w-full sm:w-[240px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="label-asc">Alphabetical (A → Z)</SelectItem>
                <SelectItem value="label-desc">Alphabetical (Z → A)</SelectItem>
                {playerLabels.map((_, i) => (
                  <SelectItem key={`raw-hi-${i}`} value={`raw-hi-${i}`}>
                    Player {i + 1} · Raw · Highest first
                  </SelectItem>
                ))}
                {playerLabels.map((_, i) => (
                  <SelectItem key={`raw-lo-${i}`} value={`raw-lo-${i}`}>
                    Player {i + 1} · Raw · Lowest first
                  </SelectItem>
                ))}
                {playerLabels.map((_, i) => (
                  <SelectItem key={`per90-hi-${i}`} value={`per90-hi-${i}`}>
                    Player {i + 1} · /90 · Highest first
                  </SelectItem>
                ))}
                {playerLabels.map((_, i) => (
                  <SelectItem key={`per90-lo-${i}`} value={`per90-lo-${i}`}>
                    Player {i + 1} · /90 · Lowest first
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : null}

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
          {summaryIds.length > 0 &&
            (viewMode === "bars" ? (
              <ComparisonProgressionSection
                title="Career Summary"
                result={comparison}
                playerLabels={playerLabels}
                statisticIds={summaryIds}
                mode={barMode}
                sort={sortMode}
                sortDir={sortDir}
              />
            ) : (
              <MultiComparisonTable
                title="Career Summary"
                result={comparison}
                playerLabels={playerLabels}
                statisticIds={summaryIds}
                sort={sortMode}
                sortDir={sortDir}
              />
            ))}
          {SECTIONS.map((sec) => {
            const ids = statisticIdsInCategory(readyStats, sec.key);
            if (ids.length === 0) return null;
            // Hide the goalkeeping section unless at least one GK is selected.
            if (sec.key === ("goalkeeping" as StatisticCategory) && !anyGoalkeeper) {
              return null;
            }
            return viewMode === "bars" ? (
              <ComparisonProgressionSection
                key={sec.key}
                title={sec.title}
                result={comparison}
                playerLabels={playerLabels}
                statisticIds={ids}
                mode={barMode}
                sort={sortMode}
                sortDir={sortDir}
              />
            ) : (
              <MultiComparisonTable
                key={sec.key}
                title={sec.title}
                result={comparison}
                playerLabels={playerLabels}
                statisticIds={ids}
                sort={sortMode}
                sortDir={sortDir}
              />
            );
          })}
          <RadarView
            input={radarFromPlayerComparison(comparison, playerLabels)}
            categoryLabels={{ creation: "Passing & Creation" }}
            autoTemplate={pickTemplateForPositions(
              activePositions.map((p) => positionGroup(p)),
            )}
            positionMismatchMessage={
              positionMismatch
                ? "Comparing players from different position groups. The radar still renders; interpret with care."
                : null
            }
            title="Radar"
          />
        </div>
      ) : null}
    </div>
  );
}
