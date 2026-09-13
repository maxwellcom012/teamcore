// Phase 14F — Team Profile view.
//
// Composition-only: loads dataset + team statistics ONCE, then reprojects
// derived shapes through pure functions. Sorting/tab UI never re-runs the
// engine; only `filters` changes force recomputation via a single useMemo.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  createTeamStatisticsEngine,
  type TeamStatisticFilters,
} from "@/lib/team-statistics";
import { getTeamStatisticsDataset } from "@/lib/team-statistics.functions";
import { getTeamProfileDataset } from "@/lib/team-profile.functions";
import { listSeasons } from "@/lib/seasons.functions";
import {
  deriveCompetitionBreakdown,
  deriveRoster,
  deriveSquadOverview,
  deriveTeamIdentity,
  POSITION_GROUPS,
} from "@/lib/team-profile";
import { qk } from "@/lib/query-keys";

import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SortableHead, useTableSort } from "@/components/common/sortable-table";
import { useTeamFilters } from "@/lib/team-filters";
import { TeamGlobalFilterBar } from "@/components/team-profile/team-filter-bar";
import { TeamStatisticsTab } from "@/components/team-statistics";
import { TeamIntelligenceView } from "@/components/team-intelligence";

// The 15 figures the Overview shows outright. Everything else stays in the
// full statistics table behind "Analyst details". Estimated metrics are
// deliberately excluded here.
const KEY_NUMBERS: { id: string; label: string; suffix?: "%"; digits?: number }[] = [
  { id: "matches", label: "Matches" },
  { id: "wins", label: "Wins" },
  { id: "draws", label: "Draws" },
  { id: "losses", label: "Losses" },
  { id: "win_percentage", label: "Win %", suffix: "%" },
  { id: "goals_for", label: "Goals for" },
  { id: "goals_against", label: "Goals against" },
  { id: "shots", label: "Shots" },
  { id: "shots_on_target", label: "Shots on target" },
  { id: "xg_for", label: "xG", digits: 2 },
  { id: "total_passes", label: "Passes" },
  { id: "pass_accuracy", label: "Pass accuracy", suffix: "%" },
  { id: "ball_recoveries", label: "Ball recoveries" },
  { id: "interceptions", label: "Interceptions" },
  { id: "clearances", label: "Clearances" },
];

function fmt(n: number | null, digits = 0) {
  if (n === null || Number.isNaN(n)) return "—";
  return digits === 0 ? String(Math.round(n)) : n.toFixed(digits);
}

function statValue(
  stats: { [id: string]: { raw: number | null } } | null | undefined,
  id: string,
): number | null {
  if (!stats) return null;
  const s = stats[id];
  return s ? s.raw : null;
}

function competitionLabel(key: string): string {
  switch (key) {
    case "league":
      return "League";
    case "cup":
      return "Cup";
    case "friendly":
      return "Friendly";
    case "tournament":
      return "Tournament";
    case "training_match":
      return "Training match";
    default:
      return key;
  }
}

export function TeamProfileView() {
  const { filters } = useTeamFilters();

  const statsDatasetQuery = useQuery({
    queryKey: ["team-statistics", "dataset"] as const,
    queryFn: () => getTeamStatisticsDataset(),
  });
  const profileDatasetQuery = useQuery({
    queryKey: ["team-profile", "dataset"] as const,
    queryFn: () => getTeamProfileDataset(),
  });
  const seasonsQuery = useQuery({
    queryKey: qk.seasons,
    queryFn: () => listSeasons(),
  });

  // Engine constructed once per dataset (never per filter/sort change).
  const engine = useMemo(
    () => (statsDatasetQuery.data ? createTeamStatisticsEngine(statsDatasetQuery.data) : null),
    [statsDatasetQuery.data],
  );

  // Recomputes ONLY when the engine or filters change.
  const stats = useMemo(
    () => (engine ? engine.getTeamStatistics(filters) : null),
    [engine, filters],
  );

  const identity = useMemo(() => (stats ? deriveTeamIdentity(stats) : null), [stats]);
  const squadOverview = useMemo(
    () =>
      profileDatasetQuery.data
        ? deriveSquadOverview(profileDatasetQuery.data.players)
        : null,
    [profileDatasetQuery.data],
  );
  const roster = useMemo(
    () =>
      profileDatasetQuery.data ? deriveRoster(profileDatasetQuery.data, filters) : null,
    [profileDatasetQuery.data, filters],
  );

  // Competition breakdown reuses the underlying (filtered) matches array
  // from the statistics dataset; ignores season/comp/venue filters that
  // would collapse groups to a single row, but honors date range so the
  // section stays scoped to what the user is looking at.
  const competitionBreakdown = useMemo(() => {
    if (!statsDatasetQuery.data) return null;
    const rows = statsDatasetQuery.data.matches.filter((m) => {
      if (filters.date_from && m.kickoff_at < filters.date_from) return false;
      if (filters.date_to && m.kickoff_at.slice(0, 10) > filters.date_to) return false;
      if (typeof filters.season_id === "string" && m.season_id !== filters.season_id) return false;
      return true;
    });
    return deriveCompetitionBreakdown(rows);
  }, [statsDatasetQuery.data, filters]);

  const compSort = useTableSort<
    "competition" | "matches" | "wins" | "draws" | "losses" | "goalsFor" | "goalsAgainst" | "gd"
  >("matches", "desc");
  const sortedCompetitions = compSort.apply(competitionBreakdown ?? [], {
    competition: (r) => competitionLabel(r.competition_type),
    matches: (r) => r.matches,
    wins: (r) => r.wins,
    draws: (r) => r.draws,
    losses: (r) => r.losses,
    goalsFor: (r) => r.goalsFor,
    goalsAgainst: (r) => r.goalsAgainst,
    gd: (r) => r.goalsFor - r.goalsAgainst,
  });

  const seasonOptions: { id: string; name: string }[] = useMemo(
    () => (seasonsQuery.data ?? []).map((s) => ({ id: s.id, name: s.name })),
    [seasonsQuery.data],
  );

  const currentSeasonName = useMemo(() => {
    if (typeof filters.season_id !== "string") return "All seasons";
    return seasonOptions.find((s) => s.id === filters.season_id)?.name ?? "—";
  }, [filters.season_id, seasonOptions]);

  const isLoading = statsDatasetQuery.isLoading || profileDatasetQuery.isLoading;
  const err = statsDatasetQuery.error ?? profileDatasetQuery.error;

  if (isLoading) return <LoadingRows rows={6} />;
  if (err) {
    return (
      <ErrorState
        message={(err as Error).message}
        reset={() => {
          statsDatasetQuery.refetch();
          profileDatasetQuery.refetch();
        }}
      />
    );
  }

  const matches = statValue(stats, "matches") ?? 0;
  const wins = statValue(stats, "wins") ?? 0;
  const draws = statValue(stats, "draws") ?? 0;
  const losses = statValue(stats, "losses") ?? 0;
  const winPct = statValue(stats, "win_percentage");
  const gf = statValue(stats, "goals_for") ?? 0;
  const ga = statValue(stats, "goals_against") ?? 0;
  const gd = statValue(stats, "goal_difference") ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <TeamGlobalFilterBar />

      {/* 1. Team Overview */}
      <Card>
        <CardHeader>
          <CardTitle>Team Overview</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 text-sm">
          <OverviewCell label="Team" value="SHABANA FC" />
          <OverviewCell label="Club" value="SHABANA FC" />
          <OverviewCell label="Season" value={currentSeasonName} />
          <OverviewCell
            label="Competition"
            value={
              filters.league_only
                ? "League"
                : filters.cup_only
                  ? "Cup"
                  : filters.friendly_only
                    ? "Friendly"
                    : filters.official_only
                      ? "Official"
                      : typeof filters.competition_type === "string"
                        ? competitionLabel(filters.competition_type)
                        : "All"
            }
          />
          <OverviewCell label="Coach" value="—" />
          <OverviewCell label="Formation (most used)" value={roster?.formation ?? "—"} />
          <OverviewCell label="Squad size" value={fmt(squadOverview?.squadSize ?? null)} />
          <OverviewCell label="Average age" value={fmt(squadOverview?.avgAgeYears ?? null, 1)} />
          <OverviewCell label="Average height" value={`${fmt(squadOverview?.avgHeightCm ?? null, 1)} cm`} />
          <OverviewCell label="Average weight" value={`${fmt(squadOverview?.avgWeightKg ?? null, 1)} kg`} />
          <div className="col-span-2 md:col-span-3 lg:col-span-4">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              Preferred foot distribution
            </div>
            <div className="mt-1 flex flex-wrap gap-2">
              <Badge variant="secondary">Right: {squadOverview?.footDistribution.right ?? 0}</Badge>
              <Badge variant="secondary">Left: {squadOverview?.footDistribution.left ?? 0}</Badge>
              <Badge variant="secondary">Both: {squadOverview?.footDistribution.both ?? 0}</Badge>
              <Badge variant="outline">Unknown: {squadOverview?.footDistribution.unknown ?? 0}</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Team Performance */}
      <Card>
        <CardHeader>
          <CardTitle>Team Performance</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-8 text-sm">
          <OverviewCell label="Matches" value={fmt(matches)} />
          <OverviewCell label="Wins" value={fmt(wins)} />
          <OverviewCell label="Draws" value={fmt(draws)} />
          <OverviewCell label="Losses" value={fmt(losses)} />
          <OverviewCell label="Win %" value={winPct === null ? "—" : `${fmt(winPct, 1)}%`} />
          <OverviewCell label="Goals for" value={fmt(gf)} />
          <OverviewCell label="Goals against" value={fmt(ga)} />
          <OverviewCell label="Goal difference" value={gd > 0 ? `+${fmt(gd)}` : fmt(gd)} />
        </CardContent>
      </Card>

      {/* 2b. Key numbers — the 15 figures a coach reads first. */}
      <Card>
        <CardHeader>
          <CardTitle>Key Numbers</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5 text-sm">
          {KEY_NUMBERS.map((k) => {
            const v = statValue(stats, k.id);
            return (
              <OverviewCell
                key={k.id}
                label={k.label}
                value={
                  v === null
                    ? "—"
                    : k.suffix === "%"
                      ? `${fmt(v, 1)}%`
                      : fmt(v, k.digits ?? 0)
                }
              />
            );
          })}
        </CardContent>
      </Card>

      {/* 2c. Team Intelligence — reliable patterns only, read from the
          existing analysis engines. */}
      <Card>
        <CardHeader>
          <CardTitle>Team Intelligence</CardTitle>
        </CardHeader>
        <CardContent>
          <TeamIntelligenceView showFilterBar={false} compact maxPatterns={6} />
        </CardContent>
      </Card>

      {/* 3. Team Identity */}
      <Card>
        <CardHeader>
          <CardTitle>Team Identity</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 text-sm">
          <IdentityCell label="Attacking style" value={identity?.attackingStyle ?? "—"} />
          <IdentityCell label="Defensive style" value={identity?.defensiveStyle ?? "—"} />
          <IdentityCell label="Possession style" value={identity?.possessionStyle ?? "—"} />
          <IdentityCell label="Build-up style" value={identity?.buildUpStyle ?? "—"} />
        </CardContent>
      </Card>

      {/* 4. Most Used Players */}
      <Card>
        <CardHeader>
          <CardTitle>Most Used Players</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <PlayerMinutesTable title="Top XI (by minutes)" rows={roster?.topXI ?? []} />
          <PlayerMinutesTable title="Bench" rows={roster?.bench ?? []} />
        </CardContent>
      </Card>

      {/* 5. Most Used Positions */}
      <Card>
        <CardHeader>
          <CardTitle>Most Used Positions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {POSITION_GROUPS.map((pos) => {
              const row = roster?.positionAppearances.find((r) => r.position === pos);
              return (
                <div
                  key={pos}
                  className="rounded-md border border-border/60 bg-muted/20 p-3"
                >
                  <div className="text-lg font-semibold">{pos}</div>
                  <div className="text-xs text-muted-foreground">
                    {row?.appearances ?? 0} apps · {row?.minutes ?? 0} min
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 6. Captain Statistics */}
      <Card>
        <CardHeader>
          <CardTitle>Captain Statistics</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-sm">
          <OverviewCell label="Captain" value={roster?.captain.displayName ?? "—"} />
          <OverviewCell label="Captain appearances" value={fmt(roster?.captain.appearances ?? 0)} />
          <OverviewCell label="Captain minutes" value={fmt(roster?.captain.minutes ?? 0)} />
        </CardContent>
      </Card>

      {/* 7. Competition Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Competition Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          {competitionBreakdown && competitionBreakdown.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <SortableHead sort={compSort} field="competition" className="h-auto py-2">Competition</SortableHead>
                    <SortableHead sort={compSort} field="matches" align="right" className="h-auto py-2">Matches</SortableHead>
                    <SortableHead sort={compSort} field="wins" align="right" className="h-auto py-2">W</SortableHead>
                    <SortableHead sort={compSort} field="draws" align="right" className="h-auto py-2">D</SortableHead>
                    <SortableHead sort={compSort} field="losses" align="right" className="h-auto py-2">L</SortableHead>
                    <SortableHead sort={compSort} field="goalsFor" align="right" className="h-auto py-2">GF</SortableHead>
                    <SortableHead sort={compSort} field="goalsAgainst" align="right" className="h-auto py-2">GA</SortableHead>
                    <SortableHead sort={compSort} field="gd" align="right" className="h-auto py-2">GD</SortableHead>
                  </tr>
                </thead>
                <tbody>
                  {sortedCompetitions.map((r) => (
                    <tr key={r.competition_type} className="border-b border-border/40">
                      <td className="py-2">{competitionLabel(r.competition_type)}</td>
                      <td className="py-2 text-right">{r.matches}</td>
                      <td className="py-2 text-right">{r.wins}</td>
                      <td className="py-2 text-right">{r.draws}</td>
                      <td className="py-2 text-right">{r.losses}</td>
                      <td className="py-2 text-right">{r.goalsFor}</td>
                      <td className="py-2 text-right">{r.goalsAgainst}</td>
                      <td className="py-2 text-right">{r.goalsFor - r.goalsAgainst}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No matches match these filters.</p>
          )}
        </CardContent>
      </Card>

      {/* 8. Analyst details — the full statistics table, unchanged. */}
      <Card>
        <CardContent className="pt-6">
          <details className="group">
            <summary className="cursor-pointer text-sm font-semibold">
              Analyst details — full team statistics
            </summary>
            <div className="mt-4">
              <TeamStatisticsTab showFilterBar={false} />
            </div>
          </details>
        </CardContent>
      </Card>
    </div>
  );
}

function OverviewCell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-0.5 font-medium">{value}</div>
    </div>
  );
}

function IdentityCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border/60 bg-muted/20 p-3">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-1 text-base font-semibold">{value}</div>
    </div>
  );
}

function PlayerMinutesTable({
  title,
  rows,
}: {
  title: string;
  rows: {
    playerId: string;
    displayName: string;
    jerseyNumber: number | null;
    primaryPosition: string | null;
    matches: number;
    minutes: number;
  }[];
}) {
  const sort = useTableSort<
    "jerseyNumber" | "displayName" | "primaryPosition" | "matches" | "minutes"
  >("minutes", "desc");
  const sortedRows = sort.apply(rows, {
    jerseyNumber: (r) => r.jerseyNumber,
    displayName: (r) => r.displayName,
    primaryPosition: (r) => r.primaryPosition,
    matches: (r) => r.matches,
    minutes: (r) => r.minutes,
  });
  return (
    <div>
      <div className="mb-2 text-sm font-semibold">{title}</div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No players match these filters.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <SortableHead sort={sort} field="jerseyNumber" className="h-auto py-2">#</SortableHead>
                <SortableHead sort={sort} field="displayName" className="h-auto py-2">Player</SortableHead>
                <SortableHead sort={sort} field="primaryPosition" className="h-auto py-2">Pos</SortableHead>
                <SortableHead sort={sort} field="matches" align="right" className="h-auto py-2">Apps</SortableHead>
                <SortableHead sort={sort} field="minutes" align="right" className="h-auto py-2">Minutes</SortableHead>
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((r) => (
                <tr key={r.playerId} className="border-b border-border/40">
                  <td className="py-2 text-muted-foreground">
                    {r.jerseyNumber ?? "—"}
                  </td>
                  <td className="py-2">{r.displayName}</td>
                  <td className="py-2">{r.primaryPosition ?? "—"}</td>
                  <td className="py-2 text-right">{r.matches}</td>
                  <td className="py-2 text-right">{r.minutes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
