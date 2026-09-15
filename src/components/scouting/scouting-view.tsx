// Phase 14I — Scouting: single stateful surface.
//
// Owns:
//   - Statistics filters (reused StatisticsFilterBar → Player Statistics Engine)
//   - Non-statistic scouting filters (position/nationality/foot/age/season)
//   - Free-text search
//   - Sort (column + raw/per90 + direction)
//   - Visible columns and pinned statistic ids
//   - Multi-select for jumping into /players/compare
//
// Reuses the existing Player Statistics Engine — no calculations happen here.

import { useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueries } from "@tanstack/react-query";
import { Pin, PinOff, Search, X } from "lucide-react";

import {
  createPlayerStatisticsEngine,
  type StatisticFilters,
} from "@/lib/player-statistics";
import { getSquadStatisticsDataset } from "@/lib/match-statistics.functions";
import { getScoutingPlayerDirectory } from "@/lib/scouting.functions";
import { listSeasons } from "@/lib/seasons.functions";
import { qk } from "@/lib/query-keys";
import {
  DEFAULT_SCOUTING_UI_FILTERS,
  collectNationalities,
  collectPreferredFeet,
  collectStatisticColumns,
  filterScoutingRows,
  projectScoutingRows,
  sortScoutingRows,
  type ScoutingRow,
  type ScoutingSortMode,
  type ScoutingUiFilters,
} from "@/lib/scouting";
import { POSITION_GROUP_LABEL, POSITION_GROUP_ORDER } from "@/lib/player-comparison";

import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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

function formatValue(v: number | null | undefined, unit?: string): string {
  if (v == null) return "—";
  const rounded =
    Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 100) / 100;
  return unit ? `${rounded}${unit === "%" ? "%" : " " + unit}` : String(rounded);
}

export function ScoutingView() {
  // ---------- data ----------
  const [datasetQuery, directoryQuery, seasonsQuery] = useQueries({
    queries: [
      {
        queryKey: ["match-statistics", "squad-dataset"] as const,
        queryFn: () => getSquadStatisticsDataset(),
      },
      {
        queryKey: ["scouting", "directory"] as const,
        queryFn: () => getScoutingPlayerDirectory(),
      },
      { queryKey: qk.seasons, queryFn: () => listSeasons() },
    ],
  });

  // ---------- filter state ----------
  const [statFilters, setStatFilters] = useState<StatisticFilters>({});
  const [uiFilters, setUiFilters] = useState<ScoutingUiFilters>({
    ...DEFAULT_SCOUTING_UI_FILTERS,
  });
  const [sortColumn, setSortColumn] = useState<string>("minutes_played");
  const [sortMode, setSortMode] = useState<ScoutingSortMode>("raw_desc");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [pinned, setPinned] = useState<string[]>([
    "matches_played",
    "minutes_played",
    "goals",
    "assists",
  ]);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // ---------- engine: built once per dataset ----------
  const engine = useMemo(
    () =>
      datasetQuery.data
        ? createPlayerStatisticsEngine(datasetQuery.data.dataset)
        : null,
    [datasetQuery.data],
  );

  // ---------- squad stats: recomputed only when stat filters change ----------
  const squadStats = useMemo(
    () => (engine ? engine.getSquadStatistics(statFilters) : {}),
    [engine, statFilters],
  );

  // ---------- projection: rows joined with directory ----------
  const allRows: ScoutingRow[] = useMemo(
    () => (directoryQuery.data ? projectScoutingRows(directoryQuery.data, squadStats) : []),
    [directoryQuery.data, squadStats],
  );

  // ---------- filter → sort ----------
  const filteredRows = useMemo(
    () => filterScoutingRows(allRows, uiFilters),
    [allRows, uiFilters],
  );
  const sortedRows = useMemo(
    () => sortScoutingRows(filteredRows, { columnId: sortColumn, mode: sortMode }),
    [filteredRows, sortColumn, sortMode],
  );

  // ---------- columns ----------
  const statColumns = useMemo(() => collectStatisticColumns(allRows), [allRows]);
  const orderedStatColumns = useMemo(() => {
    const pinnedSet = new Set(pinned);
    const pinnedCols = pinned
      .map((id) => statColumns.find((c) => c.id === id))
      .filter((c): c is (typeof statColumns)[number] => !!c);
    const rest = statColumns.filter((c) => !pinnedSet.has(c.id));
    return [...pinnedCols, ...rest].filter((c) => !hidden.has(c.id));
  }, [statColumns, pinned, hidden]);

  // ---------- facets ----------
  const nationalities = useMemo(() => collectNationalities(allRows), [allRows]);
  const preferredFeet = useMemo(() => collectPreferredFeet(allRows), [allRows]);
  const seasonOptions: FilterSeasonOption[] = useMemo(
    () => (seasonsQuery.data ?? []).map((s) => ({ id: s.id, name: s.name })),
    [seasonsQuery.data],
  );

  const navigate = useNavigate();

  const isLoading = datasetQuery.isLoading || directoryQuery.isLoading;
  const error = datasetQuery.error ?? directoryQuery.error;
  if (isLoading) return <LoadingRows rows={6} />;
  if (error) {
    return (
      <ErrorState
        message={(error as Error).message}
        reset={() => {
          datasetQuery.refetch();
          directoryQuery.refetch();
        }}
      />
    );
  }

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 4) next.add(id);
      return next;
    });
  };

  const togglePin = (id: string) => {
    setPinned((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );
  };

  const toggleHidden = (id: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSortClick = (columnId: string) => {
    if (columnId !== sortColumn) {
      setSortColumn(columnId);
      setSortMode("raw_desc");
      return;
    }
    // Cycle: raw_desc → raw_asc → per90_desc → per90_asc → raw_desc
    const cycle: ScoutingSortMode[] = ["raw_desc", "raw_asc", "per90_desc", "per90_asc"];
    setSortMode(cycle[(cycle.indexOf(sortMode) + 1) % cycle.length]);
  };

  const sortIndicator = (columnId: string): string => {
    if (columnId !== sortColumn) return "";
    return (
      { raw_desc: "↓ raw", raw_asc: "↑ raw", per90_desc: "↓ /90", per90_asc: "↑ /90" }[sortMode]
    );
  };

  const compareHref =
    selected.size >= 2
      ? { to: "/players/compare" as const, search: { players: [...selected].join(",") } }
      : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Statistics filters — the ONLY thing that recomputes the engine */}
      <StatisticsFilterBar
        seasons={seasonOptions}
        value={statFilters}
        onChange={setStatFilters}
      />

      {/* Non-statistic scouting filters */}
      <div className="grid grid-cols-2 items-end gap-3 rounded-md border border-border/60 bg-background p-3 sm:flex sm:flex-wrap">
        <div className="col-span-2 flex min-w-0 flex-col gap-1">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">
            Search
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={uiFilters.search}
              onChange={(e) => setUiFilters((f) => ({ ...f, search: e.target.value }))}
              placeholder="Name, position, team, nationality"
              className="w-full pl-8 sm:w-[260px]"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">Position</label>
          <Select
            value={uiFilters.positionGroup}
            onValueChange={(v) =>
              setUiFilters((f) => ({
                ...f,
                positionGroup: v as ScoutingUiFilters["positionGroup"],
              }))
            }
          >
            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All positions</SelectItem>
              {POSITION_GROUP_ORDER.map((g) => (
                <SelectItem key={g} value={g}>{POSITION_GROUP_LABEL[g]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">Team / Season</label>
          <Select
            value={uiFilters.seasonId}
            onValueChange={(v) => setUiFilters((f) => ({ ...f, seasonId: v }))}
          >
            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All seasons</SelectItem>
              {seasonOptions.map((s) => (
                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">Nationality</label>
          <Select
            value={uiFilters.nationality}
            onValueChange={(v) => setUiFilters((f) => ({ ...f, nationality: v }))}
          >
            <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All nationalities</SelectItem>
              {nationalities.map((n) => (
                <SelectItem key={n} value={n}>{n}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">Preferred foot</label>
          <Select
            value={uiFilters.preferredFoot}
            onValueChange={(v) => setUiFilters((f) => ({ ...f, preferredFoot: v }))}
          >
            <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any foot</SelectItem>
              {preferredFeet.map((n) => (
                <SelectItem key={n} value={n}>{n}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">Age min</label>
          <Input
            type="number"
            min={0}
            className="w-[80px]"
            value={uiFilters.ageMin ?? ""}
            onChange={(e) =>
              setUiFilters((f) => ({
                ...f,
                ageMin: e.target.value === "" ? null : Number(e.target.value),
              }))
            }
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs uppercase tracking-wider text-muted-foreground">Age max</label>
          <Input
            type="number"
            min={0}
            className="w-[80px]"
            value={uiFilters.ageMax ?? ""}
            onChange={(e) =>
              setUiFilters((f) => ({
                ...f,
                ageMax: e.target.value === "" ? null : Number(e.target.value),
              }))
            }
          />
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setUiFilters({ ...DEFAULT_SCOUTING_UI_FILTERS })}
        >
          Reset
        </Button>
      </div>

      {/* Selection + column picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>{sortedRows.length} players</span>
          {selected.size > 0 && (
            <>
              <span>•</span>
              <Badge variant="secondary">{selected.size} selected</Badge>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                Clear
              </Button>
              <Button
                size="sm"
                disabled={!compareHref}
                onClick={() => compareHref && navigate(compareHref)}
              >
                Compare selected
              </Button>
            </>
          )}
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm">Columns</Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 max-h-[420px] overflow-auto" align="end">
            <div className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">
              Show / pin statistics
            </div>
            <ul className="flex flex-col gap-1">
              {statColumns.map((c) => {
                const isHidden = hidden.has(c.id);
                const isPinned = pinned.includes(c.id);
                return (
                  <li key={c.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={!isHidden}
                      onCheckedChange={() => toggleHidden(c.id)}
                    />
                    <span className="flex-1 truncate">{c.label}</span>
                    <button
                      type="button"
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-md hover:bg-muted ${
                        isPinned ? "text-primary" : "text-muted-foreground"
                      }`}
                      onClick={() => togglePin(c.id)}
                      aria-label={isPinned ? "Unpin" : "Pin"}
                    >
                      {isPinned ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </PopoverContent>
        </Popover>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-md border border-border/60">
        <table className="min-w-full text-sm">
          <thead className="bg-muted/40">
            <tr>
              <th className="w-8 px-2 py-2"></th>
              <th
                className="cursor-pointer px-3 py-2 text-left font-medium"
                onClick={() => handleSortClick("player")}
              >
                Player {sortIndicator("player")}
              </th>
              <th
                className="cursor-pointer px-3 py-2 text-left font-medium"
                onClick={() => handleSortClick("position")}
              >
                Position {sortIndicator("position")}
              </th>
              <th className="px-3 py-2 text-left font-medium">Age</th>
              <th className="px-3 py-2 text-left font-medium">Nat.</th>
              <th className="px-3 py-2 text-left font-medium">Foot</th>
              {orderedStatColumns.map((c) => (
                <th
                  key={c.id}
                  className="cursor-pointer px-3 py-2 text-right font-medium"
                  onClick={() => handleSortClick(c.id)}
                  title={c.label}
                >
                  <span className="whitespace-nowrap">
                    {pinned.includes(c.id) && (
                      <Pin className="mr-1 inline h-3 w-3 text-primary" />
                    )}
                    {c.label} {sortIndicator(c.id)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedRows.length === 0 && (
              <tr>
                <td
                  colSpan={6 + orderedStatColumns.length}
                  className="px-3 py-8 text-center text-muted-foreground"
                >
                  No players match the current filters.
                </td>
              </tr>
            )}
            {sortedRows.map((r) => {
              const showPer90 = sortMode.startsWith("per90");
              return (
                <tr key={r.player_id} className="border-t border-border/60 hover:bg-muted/30">
                  <td className="px-2 py-2">
                    <Checkbox
                      checked={selected.has(r.player_id)}
                      onCheckedChange={() => toggleSelect(r.player_id)}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      to="/players/$id"
                      params={{ id: r.player_id }}
                      className="font-medium text-foreground hover:underline"
                    >
                      {r.display_name}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {r.primary_position ?? "—"}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{r.age ?? "—"}</td>
                  <td className="px-3 py-2 text-muted-foreground">{r.nationality ?? "—"}</td>
                  <td className="px-3 py-2 text-muted-foreground">{r.preferred_foot ?? "—"}</td>
                  {orderedStatColumns.map((c) => {
                    const s = r.stats[c.id];
                    const val = !s
                      ? null
                      : showPer90
                        ? s.per90
                        : s.raw;
                    return (
                      <td key={c.id} className="px-3 py-2 text-right tabular-nums">
                        {formatValue(val, s?.unit)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selected.size === 1 && (
        <p className="text-xs text-muted-foreground">
          Select at least 2 players (up to 4) to open the comparison view.
        </p>
      )}

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Selected:
          {[...selected].map((id) => {
            const r = allRows.find((x) => x.player_id === id);
            return (
              <Badge key={id} variant="outline" className="gap-1">
                {r?.display_name ?? id}
                <button
                  type="button"
                  onClick={() => toggleSelect(id)}
                  aria-label="Remove from selection"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            );
          })}
        </div>
      )}
    </div>
  );
}
