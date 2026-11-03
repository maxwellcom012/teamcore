// The single global filter bar for every Team Analysis module (Phase 8.10).
//
// It reads and writes the shared team filter store, so switching tabs keeps
// season, competition, venue, date range, match — and, where relevant, the
// player — exactly as the coach left them. It is presentation only: no metric
// is calculated here.

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { listSeasons } from "@/lib/seasons.functions";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { getTeamAnalysisMatchOptions } from "@/lib/team-analysis.functions";
import type { TeamStatisticFilters } from "@/lib/team-statistics";
import { useTeamFilters } from "@/lib/team-filters";

type ScopeKey =
  | "all"
  | "official"
  | "league"
  | "cup"
  | "tournament"
  | "friendly"
  | "training_match";

type VenueKey = "all" | "home" | "away";

const ALL = "all";

function readScope(f: TeamStatisticFilters): ScopeKey {
  if (f.official_only) return "official";
  if (f.league_only) return "league";
  if (f.cup_only) return "cup";
  if (f.friendly_only) return "friendly";
  const c = Array.isArray(f.competition_type) ? f.competition_type[0] : f.competition_type;
  if (
    c === "league" ||
    c === "cup" ||
    c === "tournament" ||
    c === "friendly" ||
    c === "training_match"
  ) {
    return c;
  }
  return "all";
}

function writeScope(f: TeamStatisticFilters, scope: ScopeKey): TeamStatisticFilters {
  const next: TeamStatisticFilters = { ...f };
  delete next.official_only;
  delete next.league_only;
  delete next.cup_only;
  delete next.friendly_only;
  delete next.competition_type;
  if (scope === "all") return next;
  if (scope === "official") next.official_only = true;
  else next.competition_type = scope;
  return next;
}

function readVenue(f: TeamStatisticFilters): VenueKey {
  if (f.home_only) return "home";
  if (f.away_only) return "away";
  const v = Array.isArray(f.venue_type) ? f.venue_type[0] : f.venue_type;
  if (v === "home" || v === "away") return v;
  return "all";
}

function writeVenue(f: TeamStatisticFilters, venue: VenueKey): TeamStatisticFilters {
  const next: TeamStatisticFilters = { ...f };
  delete next.home_only;
  delete next.away_only;
  delete next.venue_type;
  if (venue === "home") next.home_only = true;
  else if (venue === "away") next.away_only = true;
  return next;
}

interface RosterRow {
  id: string;
  full_name: string;
  jersey_number?: number | null;
}

export interface TeamGlobalFilterBarProps {
  /** Show the "Player involved" selector (modules that support it). */
  showPlayer?: boolean;
  /** Stack the controls in one column (sidebar layouts). */
  vertical?: boolean;
}

export function TeamGlobalFilterBar({ showPlayer = false, vertical = false }: TeamGlobalFilterBarProps) {
  const { filters, setFilters, playerId, setPlayerId, reset } = useTeamFilters();

  const seasonsQ = useQuery({ queryKey: qk.seasons, queryFn: () => listSeasons() });
  const datasetQ = useQuery({
    queryKey: ["team-analysis", "matches"] as const,
    queryFn: () => getTeamAnalysisMatchOptions(),
  });
  const rosterQ = useQuery({
    queryKey: ["players", "list", { status: "all", pageSize: 200 }] as const,
    queryFn: () => listPlayers({ data: { status: "all", page: 1, pageSize: 200 } }),
    enabled: showPlayer,
  });

  const seasonValue = (Array.isArray(filters.season_id) ? filters.season_id[0] : filters.season_id) ?? ALL;
  const scope = readScope(filters);
  const venue = readVenue(filters);
  const selectedIds = filters.match_ids ?? [];
  const setMatches = (ids: string[]) => {
    const next: TeamStatisticFilters = { ...filters };
    const unique = [...new Set(ids)];
    if (unique.length === 0) delete next.match_ids;
    else next.match_ids = unique;
    setFilters(next);
  };

  // Match options honour the other filters, so the list never offers a match
  // the current season / competition / venue / date scope excludes.
  const matchOptions = useMemo(() => {
    const rows = datasetQ.data?.matches ?? [];
    const seasonId = seasonValue === ALL ? null : seasonValue;
    const from = filters.date_from?.slice(0, 10);
    const to = filters.date_to?.slice(0, 10);
    const competitions =
      scope === "all"
        ? null
        : scope === "official"
          ? ["league", "cup", "tournament"]
          : [scope];
    return rows
      .filter((m) => {
        if (seasonId && m.season_id !== seasonId) return false;
        if (competitions && !competitions.includes(String(m.competition_type))) return false;
        if (venue !== "all" && String(m.venue_type) !== venue) return false;
        const day = m.kickoff_at?.slice(0, 10);
        if (from && day && day < from) return false;
        if (to && day && day > to) return false;
        return true;
      })
      .sort((a, b) => (b.kickoff_at ?? "").localeCompare(a.kickoff_at ?? ""))
      .map((m) => ({
        id: m.id,
        kind: String(m.competition_type ?? "").replace("_", " "),
        label: `${m.opponent_name ? `vs ${m.opponent_name}` : "Match"}${
          m.kickoff_at ? ` · ${m.kickoff_at.slice(0, 10)}` : ""
        }`,
      }));
  }, [datasetQ.data, seasonValue, scope, venue, filters.date_from, filters.date_to]);

  const players = useMemo(
    () =>
      ((rosterQ.data?.rows ?? []) as RosterRow[]).map((p) => ({
        id: p.id,
        label: p.jersey_number ? `${p.full_name} (${p.jersey_number})` : p.full_name,
      })),
    [rosterQ.data],
  );

  const dirty = Object.keys(filters).length > 0 || playerId !== ALL;
  const wrapper = vertical
    ? "flex flex-col gap-3 rounded-md border border-border/60 bg-muted/30 p-3"
    : "flex flex-wrap items-end gap-3 rounded-md border border-border/60 bg-muted/30 p-3";
  const field = vertical ? "flex w-full flex-col gap-1" : "flex min-w-[150px] flex-1 flex-col gap-1 sm:flex-none";
  const trigger = vertical ? "w-full" : "w-full sm:w-[170px]";

  return (
    <div className={wrapper}>
      <div className={field}>
        <label className="text-xs uppercase tracking-wider text-muted-foreground">Season</label>
        <Select
          value={seasonValue}
          onValueChange={(v) => {
            const next: TeamStatisticFilters = { ...filters };
            if (v === ALL) delete next.season_id;
            else next.season_id = v;
            delete next.match_ids;
            setFilters(next);
          }}
        >
          <SelectTrigger className={trigger}>
            <SelectValue placeholder="All seasons" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All seasons</SelectItem>
            {(seasonsQ.data ?? []).map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className={field}>
        <label className="text-xs uppercase tracking-wider text-muted-foreground">Competition</label>
        <Select
          value={scope}
          onValueChange={(v) => {
            const next = writeScope(filters, v as ScopeKey);
            delete next.match_ids;
            setFilters(next);
          }}
        >
          <SelectTrigger className={trigger}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All matches</SelectItem>
            <SelectItem value="official">Official only</SelectItem>
            <SelectItem value="league">League</SelectItem>
            <SelectItem value="cup">Cup</SelectItem>
            <SelectItem value="tournament">Tournament</SelectItem>
            <SelectItem value="friendly">Friendly</SelectItem>
            <SelectItem value="training_match">Training match</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className={field}>
        <label className="text-xs uppercase tracking-wider text-muted-foreground">Venue</label>
        <Select
          value={venue}
          onValueChange={(v) => {
            const next = writeVenue(filters, v as VenueKey);
            delete next.match_ids;
            setFilters(next);
          }}
        >
          <SelectTrigger className={trigger}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Home &amp; away</SelectItem>
            <SelectItem value="home">Home</SelectItem>
            <SelectItem value="away">Away</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className={vertical ? "grid grid-cols-2 gap-2" : "flex items-end gap-2"}>
        <div className="flex flex-col gap-1">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">From</label>
          <input
            type="date"
            value={filters.date_from?.slice(0, 10) ?? ""}
            onChange={(e) => {
              const next: TeamStatisticFilters = { ...filters };
              if (e.target.value) next.date_from = e.target.value;
              else delete next.date_from;
              delete next.match_ids;
              setFilters(next);
            }}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">To</label>
          <input
            type="date"
            value={filters.date_to?.slice(0, 10) ?? ""}
            onChange={(e) => {
              const next: TeamStatisticFilters = { ...filters };
              if (e.target.value) next.date_to = e.target.value;
              else delete next.date_to;
              delete next.match_ids;
              setFilters(next);
            }}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
          />
        </div>
      </div>

      <div className={field}>
        <label className="text-xs uppercase tracking-wider text-muted-foreground">Matches</label>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className={`${trigger} h-9 justify-between px-3 text-sm font-normal`}>
              <span className="truncate">
                {selectedIds.length === 0
                  ? "All matches in scope"
                  : selectedIds.length === 1
                    ? (matchOptions.find((m) => m.id === selectedIds[0])?.label ?? "1 match selected")
                    : `${selectedIds.length} matches selected`}
              </span>
              <ChevronDown className="h-4 w-4 opacity-60" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 p-0">
            <div className="flex items-center justify-between border-b border-border/60 px-3 py-2 text-xs">
              <button
                type="button"
                className="font-medium text-primary hover:underline"
                onClick={() => setMatches(matchOptions.map((m) => m.id))}
              >
                Select all
              </button>
              <button
                type="button"
                className="text-muted-foreground hover:underline"
                onClick={() => setMatches([])}
              >
                Clear (all in scope)
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto py-1">
              {matchOptions.length === 0 ? (
                <div className="px-3 py-4 text-xs text-muted-foreground">No matches in this scope.</div>
              ) : (
                matchOptions.map((m) => {
                  const checked = selectedIds.includes(m.id);
                  return (
                    <label
                      key={m.id}
                      className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-muted/60"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(v) =>
                          setMatches(v ? [...selectedIds, m.id] : selectedIds.filter((id) => id !== m.id))
                        }
                      />
                      <span className="flex-1 truncate">{m.label}</span>
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{m.kind}</span>
                    </label>
                  );
                })
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {showPlayer ? (
        <div className={field}>
          <label className="text-xs uppercase tracking-wider text-muted-foreground">Player</label>
          <Select value={playerId} onValueChange={setPlayerId}>
            <SelectTrigger className={trigger}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Any player</SelectItem>
              {players.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      <Button variant="ghost" size="sm" onClick={reset} disabled={!dirty} className={vertical ? "self-start" : ""}>
        Reset
      </Button>
    </div>
  );
}
