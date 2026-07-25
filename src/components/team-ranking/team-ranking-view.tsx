// Team Ranking dashboard — Phase 14J.
//
// Stateful container. Responsibilities:
//   • Fetch the Team Statistics dataset ONCE.
//   • Build the Team Statistics Engine ONCE.
//   • For each team (Club × Season), call engine.getTeamStatistics(...)
//     with the shared filters. Recomputes only when filters change.
//   • Delegate ordering to the pure `rankTeams` projection.
//   • Column visibility, statistic selection, sort, and row selection
//     are UI state and never touch the engine.

import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check } from "lucide-react";

import {
  createTeamStatisticsEngine,
  listTeamStatistics,
  type TeamStatisticFilters,
  type TeamStatisticSet,
} from "@/lib/team-statistics";
import { getTeamStatisticsDataset } from "@/lib/team-statistics.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { useClubBranding } from "@/hooks/use-club-branding";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { TeamStatisticsFilterBar } from "@/components/team-statistics/team-statistics-filter-bar";
import { cn } from "@/lib/utils";
import {
  rankTeams,
  type TeamRankingEntry,
  type TeamRankingSort,
} from "@/lib/team-ranking";

interface TeamRow {
  teamId: string;
  clubName: string;
  seasonId: string;
  seasonName: string;
  label: string;
}

function formatValue(n: number | null | undefined, unit?: string): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const s = Number.isInteger(n) ? String(n) : n.toFixed(2);
  return unit ? `${s} ${unit}` : s;
}

export function TeamRankingView() {
  const navigate = useNavigate();
  const branding = useClubBranding();
  const clubName = branding.name || "Club";

  const [filters, setFilters] = useState<TeamStatisticFilters>({});
  const [rankStatId, setRankStatId] = useState<string>("win_percentage");
  const [sort, setSort] = useState<TeamRankingSort>("raw-hi");
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<string[]>([]);

  const seasonsQuery = useQuery({
    queryKey: qk.seasons,
    queryFn: () => listSeasons(),
  });

  const datasetQuery = useQuery({
    queryKey: ["team-statistics", "dataset"] as const,
    queryFn: () => getTeamStatisticsDataset(),
    staleTime: 5 * 60_000,
  });

  // Engine built ONCE per dataset.
  const engine = useMemo(
    () =>
      datasetQuery.data ? createTeamStatisticsEngine(datasetQuery.data) : null,
    [datasetQuery.data],
  );

  // "Teams" = club × season pairs. One row per registered season.
  const teams: TeamRow[] = useMemo(() => {
    const seasons = seasonsQuery.data ?? [];
    return seasons.map((s) => ({
      teamId: `${clubName}:${s.id}`,
      clubName,
      seasonId: s.id,
      seasonName: s.name,
      label: `${clubName} · ${s.name}`,
    }));
  }, [seasonsQuery.data, clubName]);

  // All registered statistics from the engine — future stats auto-appear.
  const allStats = useMemo(() => {
    if (!engine) return [] as ReturnType<typeof listTeamStatistics>;
    return listTeamStatistics();
  }, [engine]);

  // Per-team stats — engine call happens here only, memoized on filters
  // and the team list. Sort / selection / column changes do NOT retrigger.
  const statsByTeam = useMemo<Record<string, TeamStatisticSet | null>>(() => {
    const map: Record<string, TeamStatisticSet | null> = {};
    if (!engine) return map;
    for (const t of teams) {
      const merged: TeamStatisticFilters = { ...filters, season_id: t.seasonId };
      map[t.teamId] = engine.getTeamStatistics(merged);
    }
    return map;
  }, [engine, teams, filters]);

  const rankingEntries: TeamRankingEntry[] = useMemo(
    () =>
      teams
        .map((t) => {
          const stats = statsByTeam[t.teamId];
          if (!stats) return null;
          return {
            teamId: t.teamId,
            label: t.label,
            clubName: t.clubName,
            seasonId: t.seasonId,
            seasonName: t.seasonName,
            stats,
          } satisfies TeamRankingEntry;
        })
        .filter((e): e is TeamRankingEntry => !!e),
    [teams, statsByTeam],
  );

  // Pure projection — sort/rank never touches the engine.
  const rankedRows = useMemo(
    () => rankTeams({ teams: rankingEntries, statisticId: rankStatId, sort }),
    [rankingEntries, rankStatId, sort],
  );

  // Default visible columns: the ranking stat plus a curated headline set,
  // constrained to statistics actually registered.
  useEffect(() => {
    if (!allStats.length) return;
    setHiddenCols((prev) => {
      if (prev.size > 0) return prev;
      const preferred = new Set([
        "matches",
        "wins",
        "draws",
        "losses",
        "win_percentage",
        "goals_for",
        "goals_against",
        "goal_difference",
        "clean_sheets",
      ]);
      const next = new Set<string>();
      for (const s of allStats) {
        if (!preferred.has(s.id) && s.id !== rankStatId) next.add(s.id);
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allStats.length]);

  const visibleStats = useMemo(
    () => allStats.filter((s) => !hiddenCols.has(s.id)),
    [allStats, hiddenCols],
  );

  const toggleColumn = (id: string) =>
    setHiddenCols((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleSelected = (teamId: string) =>
    setSelected((prev) => {
      if (prev.includes(teamId)) return prev.filter((x) => x !== teamId);
      if (prev.length >= 4) return prev;
      return [...prev, teamId];
    });

  const openCompare = () => {
    if (selected.length < 2) return;
    void navigate({
      to: "/team/compare",
      search: { teams: selected.join(",") },
    });
  };

  if (datasetQuery.isLoading || seasonsQuery.isLoading) {
    return <LoadingRows rows={4} />;
  }
  if (datasetQuery.error) {
    return (
      <ErrorState
        message={(datasetQuery.error as Error).message}
        reset={() => datasetQuery.refetch()}
      />
    );
  }
  if (teams.length === 0) {
    return (
      <EmptyState
        title="No seasons yet"
        description="Create a season to see the team's ranking across seasons."
      />
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <TeamStatisticsFilterBar
        seasons={(seasonsQuery.data ?? []).map((s) => ({ id: s.id, name: s.name }))}
        value={{ ...filters, season_id: undefined }}
        onChange={(next) => {
          // Season is per-row in rankings; strip it from shared filters.
          const cleaned = { ...next };
          delete cleaned.season_id;
          setFilters(cleaned);
        }}
      />

      <div className="flex flex-wrap items-end justify-between gap-3 rounded-md border border-border/60 bg-muted/30 p-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs uppercase tracking-wider text-muted-foreground">
              Rank by
            </label>
            <Select value={rankStatId} onValueChange={setRankStatId}>
              <SelectTrigger className="w-[220px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allStats.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs uppercase tracking-wider text-muted-foreground">
              Order
            </label>
            <Select value={sort} onValueChange={(v) => setSort(v as TeamRankingSort)}>
              <SelectTrigger className="w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="raw-hi">Highest Raw</SelectItem>
                <SelectItem value="raw-lo">Lowest Raw</SelectItem>
                <SelectItem value="per-match-hi">Highest Per Match</SelectItem>
                <SelectItem value="per-match-lo">Lowest Per Match</SelectItem>
                <SelectItem value="label-asc">Team A → Z</SelectItem>
                <SelectItem value="label-desc">Team Z → A</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm">
                Columns ({visibleStats.length}/{allStats.length})
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="max-h-[360px] w-[260px] overflow-auto p-2">
              <div className="flex flex-col gap-1">
                {allStats.map((s) => {
                  const visible = !hiddenCols.has(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleColumn(s.id)}
                      className={cn(
                        "flex items-center justify-between rounded-sm px-2 py-1 text-left text-sm hover:bg-muted",
                        visible ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      <span className="truncate">{s.label}</span>
                      {visible ? <Check className="h-4 w-4 text-primary" /> : null}
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {selected.length} selected
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelected([])}
            disabled={selected.length === 0}
          >
            Clear
          </Button>
          <Button size="sm" onClick={openCompare} disabled={selected.length < 2}>
            Compare
            <ArrowRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[40px]" />
              <TableHead className="w-[60px]">#</TableHead>
              <TableHead className="min-w-[200px]">Team</TableHead>
              {visibleStats.map((s) => (
                <TableHead key={s.id} className="text-right">
                  <div className="flex flex-col items-end">
                    <span>{s.label}</span>
                    <span className="text-[10px] font-normal uppercase tracking-wider text-muted-foreground">
                      Raw · /Match
                    </span>
                  </div>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rankedRows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={visibleStats.length + 3}
                  className="py-6 text-center text-sm text-muted-foreground"
                >
                  No teams match the current filters.
                </TableCell>
              </TableRow>
            ) : (
              rankedRows.map((row) => {
                const isSelected = selected.includes(row.teamId);
                const isRankLeader = row.rank === 1;
                return (
                  <TableRow
                    key={row.teamId}
                    className={cn(isSelected && "bg-primary/5")}
                  >
                    <TableCell>
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleSelected(row.teamId)}
                        disabled={!isSelected && selected.length >= 4}
                        aria-label={`Select ${row.label}`}
                      />
                    </TableCell>
                    <TableCell
                      className={cn(
                        "font-mono text-sm",
                        isRankLeader && "font-semibold text-primary",
                      )}
                    >
                      {row.rank ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Link
                        to="/team/profile"
                        className="font-medium hover:underline"
                      >
                        {row.label}
                      </Link>
                    </TableCell>
                    {visibleStats.map((s) => {
                      const r = row.stats[s.id];
                      const isRankCol = s.id === rankStatId;
                      return (
                        <TableCell
                          key={s.id}
                          className={cn(
                            "text-right tabular-nums",
                            isRankCol && "bg-muted/40 font-medium",
                          )}
                        >
                          <div>{formatValue(r?.raw, r?.unit)}</div>
                          <div className="text-xs text-muted-foreground">
                            {formatValue(r?.perMatch, r?.unit)}
                          </div>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
