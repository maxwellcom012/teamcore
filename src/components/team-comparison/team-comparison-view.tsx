// Stateful container for the Team Comparison view (2–4 teams).
//
// Responsibilities:
//   • Manage 2–4 team slots (Club × Season) and shared team filters.
//   • Sync the selection to the URL (?teams=id,id,...).
//   • Fetch the Team Statistics dataset ONCE (shared across all teams).
//   • Build the Team Statistics Engine ONCE from that dataset.
//   • Per team, run engine.getTeamStatistics({...filters, season_id}) —
//     this runs only when filters or team selection change, never on
//     sort / tab / layout changes.
//   • Hand the resulting TeamStatisticSets to the pure comparison engine.
//
// No calculations live here; every number comes from the Team Statistics
// Engine. The comparison layer is a pure projection over those results.

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";

import {
  createTeamStatisticsEngine,
  type TeamStatisticCategory,
  type TeamStatisticFilters,
  type TeamStatisticSet,
} from "@/lib/team-statistics";
import { getTeamStatisticsDataset } from "@/lib/team-statistics.functions";
import {
  compareTeamsMulti,
  type TeamComparisonEntry,
} from "@/lib/team-comparison";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import { useClubBranding } from "@/hooks/use-club-branding";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TeamStatisticsFilterBar } from "@/components/team-statistics/team-statistics-filter-bar";

import {
  GroupedTeamPicker,
  type GroupedTeamOption,
} from "./grouped-team-picker";
import {
  MultiTeamComparisonTable,
  type TeamComparisonSortMode,
} from "./multi-team-comparison-table";
import { radarFromTeamComparison } from "@/lib/radar";
import { RadarView } from "@/components/radar";

const MIN_TEAMS = 2;
const MAX_TEAMS = 4;

export interface TeamComparisonViewProps {
  initialTeamIds?: string[];
}

// Ordered category sections — automatically populated from whatever ids
// each category yields at render time. No hardcoded statistic ids.
const SECTIONS: Array<{ key: TeamStatisticCategory; title: string }> = [
  { key: "participation", title: "Results" },
  { key: "scoring", title: "Goals & Scoring" },
  { key: "attacking", title: "Attacking" },
  { key: "possession", title: "Passing & Possession" },
  { key: "defensive", title: "Defensive" },
  { key: "discipline", title: "Discipline" },
  { key: "other", title: "Other" },
];

function statisticIdsInCategory(
  sets: (TeamStatisticSet | null)[],
  category: TeamStatisticCategory,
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

type SortOption =
  | "label-asc"
  | "label-desc"
  | `raw-hi-${number}`
  | `raw-lo-${number}`
  | `pm-hi-${number}`
  | `pm-lo-${number}`;

function resolveSort(
  opt: SortOption,
): { sort: TeamComparisonSortMode; dir: "asc" | "desc" } {
  if (opt === "label-asc") return { sort: { kind: "label" }, dir: "asc" };
  if (opt === "label-desc") return { sort: { kind: "label" }, dir: "desc" };
  const [kind, direction, idxStr] = opt.split("-");
  const teamIndex = Number(idxStr);
  const dir: "asc" | "desc" = direction === "hi" ? "desc" : "asc";
  const sortKind: "raw" | "perMatch" = kind === "raw" ? "raw" : "perMatch";
  return { sort: { kind: sortKind, teamIndex }, dir };
}

export function TeamComparisonView({
  initialTeamIds = [],
}: TeamComparisonViewProps = {}) {
  const navigate = useNavigate();

  const [slots, setSlots] = useState<(string | null)[]>(() => {
    const seed = initialTeamIds.filter(Boolean).slice(0, MAX_TEAMS);
    while (seed.length < MIN_TEAMS) seed.push(null as unknown as string);
    return seed as (string | null)[];
  });
  const [filters, setFilters] = useState<TeamStatisticFilters>({});
  const [sortOption, setSortOption] = useState<SortOption>("label-asc");

  const branding = useClubBranding();
  const clubName = branding.name || "Club";

  const seasonsQuery = useQuery({
    queryKey: qk.seasons,
    queryFn: () => listSeasons(),
  });

  // Team dataset — fetched ONCE and shared by every team slot. The engine
  // is built once per dataset; filter changes only recompute per-team
  // TeamStatisticSets via engine.getTeamStatistics.
  const datasetQuery = useQuery({
    queryKey: ["team-statistics", "dataset"] as const,
    queryFn: () => getTeamStatisticsDataset(),
    staleTime: 5 * 60_000,
  });

  const engine = useMemo(
    () =>
      datasetQuery.data ? createTeamStatisticsEngine(datasetQuery.data) : null,
    [datasetQuery.data],
  );

  const teamOptions: GroupedTeamOption[] = useMemo(() => {
    const seasons = seasonsQuery.data ?? [];
    return seasons.map((s) => ({
      id: `${clubName}:${s.id}`,
      clubName,
      seasonId: s.id,
      seasonName: s.name,
      label: `${clubName} · ${s.name}`,
    }));
  }, [seasonsQuery.data, clubName]);

  const optionById = (id: string | null) =>
    id ? teamOptions.find((o) => o.id === id) ?? null : null;

  const activeIds = slots.filter((id): id is string => !!id);
  const activeKey = activeIds.join(",");

  useEffect(() => {
    void navigate({
      to: "/team/compare",
      search: activeKey ? { teams: activeKey } : {},
      replace: true,
    });
  }, [activeKey, navigate]);

  // Per-team stats: engine.getTeamStatistics({ ...userFilters, season_id }).
  // Only recomputes when engine / filters / active team set change.
  const statsByTeam = useMemo<Record<string, TeamStatisticSet | null>>(() => {
    const map: Record<string, TeamStatisticSet | null> = {};
    if (!engine) {
      for (const id of activeIds) map[id] = null;
      return map;
    }
    for (const id of activeIds) {
      const opt = optionById(id);
      if (!opt) {
        map[id] = null;
        continue;
      }
      const merged: TeamStatisticFilters = { ...filters };
      if (opt.seasonId) merged.season_id = opt.seasonId;
      map[id] = engine.getTeamStatistics(merged);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, filters, activeKey, teamOptions]);

  const comparison = useMemo(() => {
    const ready: TeamComparisonEntry[] = activeIds
      .map((id) => {
        const opt = optionById(id);
        const stats = statsByTeam[id];
        if (!opt || !stats) return null;
        return {
          teamId: id,
          label: opt.label,
          clubName: opt.clubName,
          seasonId: opt.seasonId,
          seasonName: opt.seasonName,
          stats,
        } satisfies TeamComparisonEntry;
      })
      .filter((x): x is TeamComparisonEntry => !!x);
    if (ready.length < MIN_TEAMS) return null;
    return compareTeamsMulti({ teams: ready });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, statsByTeam, teamOptions]);

  const setSlot = (idx: number, value: string | null) =>
    setSlots((prev) => {
      const next = [...prev];
      next[idx] = value;
      return next;
    });
  const addSlot = () =>
    setSlots((prev) => (prev.length >= MAX_TEAMS ? prev : [...prev, null]));
  const removeSlot = (idx: number) =>
    setSlots((prev) => {
      if (prev.length <= MIN_TEAMS) return prev;
      return prev.filter((_, i) => i !== idx);
    });

  if (datasetQuery.isLoading || seasonsQuery.isLoading) {
    return <LoadingRows rows={3} />;
  }
  if (datasetQuery.error) {
    return (
      <ErrorState
        message={(datasetQuery.error as Error).message}
        reset={() => datasetQuery.refetch()}
      />
    );
  }

  const teamLabels = activeIds.map((id) => optionById(id)?.label ?? "Team");
  const readyStats = activeIds.map((id) => statsByTeam[id]);

  const seasonOptions = (seasonsQuery.data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
  }));

  const { sort: sortMode, dir: sortDir } = resolveSort(sortOption);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 rounded-md border border-border/60 bg-muted/30 p-3">
        <div className="flex flex-wrap items-end gap-3">
          {slots.map((val, i) => {
            const excludeIds = slots.filter((s, j) => j !== i && !!s) as string[];
            return (
              <div key={i} className="flex items-end gap-1">
                <GroupedTeamPicker
                  label={`Team ${i + 1}`}
                  options={teamOptions}
                  value={val}
                  onChange={(id) => setSlot(i, id)}
                  excludeIds={excludeIds}
                />
                {slots.length > MIN_TEAMS && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9"
                    onClick={() => removeSlot(i)}
                    aria-label={`Remove team ${i + 1}`}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            );
          })}
          {slots.length < MAX_TEAMS && (
            <Button variant="outline" size="sm" onClick={addSlot}>
              + Add team
            </Button>
          )}
        </div>
      </div>

      <TeamStatisticsFilterBar
        seasons={seasonOptions}
        value={filters}
        onChange={setFilters}
      />

      {activeIds.length >= MIN_TEAMS && comparison ? (
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wider text-muted-foreground">
              Sort by
            </span>
            <Select
              value={sortOption}
              onValueChange={(v) => setSortOption(v as SortOption)}
            >
              <SelectTrigger className="w-[260px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="label-asc">Alphabetical (A → Z)</SelectItem>
                <SelectItem value="label-desc">Alphabetical (Z → A)</SelectItem>
                {teamLabels.map((_, i) => (
                  <SelectItem key={`raw-hi-${i}`} value={`raw-hi-${i}`}>
                    Team {i + 1} · Raw · Highest first
                  </SelectItem>
                ))}
                {teamLabels.map((_, i) => (
                  <SelectItem key={`raw-lo-${i}`} value={`raw-lo-${i}`}>
                    Team {i + 1} · Raw · Lowest first
                  </SelectItem>
                ))}
                {teamLabels.map((_, i) => (
                  <SelectItem key={`pm-hi-${i}`} value={`pm-hi-${i}`}>
                    Team {i + 1} · /Match · Highest first
                  </SelectItem>
                ))}
                {teamLabels.map((_, i) => (
                  <SelectItem key={`pm-lo-${i}`} value={`pm-lo-${i}`}>
                    Team {i + 1} · /Match · Lowest first
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      ) : null}

      {activeIds.length < MIN_TEAMS ? (
        <p className="text-sm text-muted-foreground">
          Select at least {MIN_TEAMS} teams to view a side-by-side comparison.
        </p>
      ) : !comparison ? (
        <LoadingRows rows={6} />
      ) : (
        <div className="flex flex-col gap-6">
          {SECTIONS.map((sec) => {
            const ids = statisticIdsInCategory(readyStats, sec.key);
            if (ids.length === 0) return null;
            return (
              <MultiTeamComparisonTable
                key={sec.key}
                title={sec.title}
                result={comparison}
                teamLabels={teamLabels}
                statisticIds={ids}
                sort={sortMode}
                sortDir={sortDir}
              />
            );
          })}
          <RadarView
            input={radarFromTeamComparison(comparison, teamLabels)}
            categoryLabels={{
              participation: "Results",
              scoring: "Goals & Scoring",
              possession: "Passing & Possession",
            }}
            title="Radar"
          />
        </div>
      )}
    </div>
  );
}
