// Time + player filter bar. Writes straight into the shared workspace store
// (filters.periods / minuteFrom / minuteTo / playerIds) so every map, layer
// and heatmap reacts with no per-map code.

import { useMemo, useState } from "react";
import { Check, Clock, Search, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { WorkspaceStoreApi } from "@/components/matches/tagging/workspace-store";
import type { RosterPlayer } from "@/components/matches/squad-picker";

type TimePreset = {
  key: string;
  label: string;
  periods: string[];
  from: number | null;
  to: number | null;
};

const TIME_PRESETS: readonly TimePreset[] = [
  { key: "all", label: "Entire Match", periods: [], from: null, to: null },
  { key: "1h", label: "First Half", periods: ["first_half"], from: null, to: null },
  { key: "2h", label: "Second Half", periods: ["second_half"], from: null, to: null },
  { key: "0-15", label: "0-15", periods: [], from: 0, to: 15 },
  { key: "15-30", label: "15-30", periods: [], from: 15, to: 30 },
  { key: "30-45", label: "30-45+", periods: [], from: 30, to: 45 },
  { key: "45-60", label: "45-60", periods: [], from: 45, to: 60 },
  { key: "60-75", label: "60-75", periods: [], from: 60, to: 75 },
  { key: "75-90", label: "75-90+", periods: [], from: 75, to: 200 },
];

const POSITION_GROUPS: ReadonlyArray<{ key: string; label: string; test: (p: string) => boolean }> =
  [
    { key: "gk", label: "Goalkeepers", test: (p) => /^gk|keeper/.test(p) },
    { key: "cb", label: "Centre Backs", test: (p) => /^(cb|sw)/.test(p) },
    { key: "fb", label: "Full Backs", test: (p) => /^(lb|rb|lwb|rwb)/.test(p) },
    { key: "def", label: "All Defenders", test: (p) => /^(cb|sw|lb|rb|lwb|rwb)/.test(p) },
    { key: "mid", label: "Midfielders", test: (p) => /^(cm|dm|am|cdm|cam|lm|rm|mid)/.test(p) },
    { key: "att", label: "Attackers", test: (p) => /^(cf|st|lw|rw|ss|fw)/.test(p) },
  ];

function activeTimeKey(periods: string[], from: number | null, to: number | null): string {
  const found = TIME_PRESETS.find(
    (p) =>
      p.periods.join() === periods.join() &&
      (p.from ?? null) === (from ?? null) &&
      (p.to ?? null) === (to ?? null),
  );
  return found?.key ?? "custom";
}

export function VizFilterBar({
  store,
  roster,
}: {
  store: WorkspaceStoreApi;
  roster: RosterPlayer[];
}) {
  const { filters } = store.state;
  const timeKey = activeTimeKey(filters.periods, filters.minuteFrom, filters.minuteTo);

  const selected = useMemo(() => new Set(filters.playerIds), [filters.playerIds]);
  const [query, setQuery] = useState("");
  const sortedRoster = useMemo(
    () => [...roster].sort((a, b) => (a.jersey_number ?? 99) - (b.jersey_number ?? 99)),
    [roster],
  );
  const visibleRoster = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sortedRoster;
    return sortedRoster.filter(
      (r) =>
        r.full_name.toLowerCase().includes(q) ||
        String(r.jersey_number ?? "").includes(q) ||
        (r.primary_position ?? "").toLowerCase().includes(q),
    );
  }, [sortedRoster, query]);


  const applyPreset = (p: TimePreset) =>
    store.actions.patchFilters({ periods: p.periods, minuteFrom: p.from, minuteTo: p.to });

  const applyGroup = (test: (p: string) => boolean) => {
    const ids = roster
      .filter((r) => test((r.primary_position ?? "").toLowerCase()))
      .map((r) => r.id);
    store.actions.patchFilters({ playerIds: ids });
  };

  const playerLabel =
    filters.playerIds.length === 0
      ? "Entire Team"
      : filters.playerIds.length === 1
        ? (roster.find((r) => r.id === filters.playerIds[0])?.full_name ?? "1 player")
        : `${filters.playerIds.length} players`;

  return (
    <div className="grid grid-cols-1 gap-2 rounded-xl border bg-card/60 p-2.5 xl:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="mr-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <Clock className="h-3.5 w-3.5" /> Time
        </span>
        {TIME_PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => applyPreset(p)}
            className={cn(
              "h-7 rounded-md border px-2 text-xs font-medium tabular-nums transition-colors",
              timeKey === p.key
                ? "border-primary bg-primary/10 text-primary"
                : "border-transparent bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {p.label}
          </button>
        ))}

        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant={timeKey === "custom" ? "default" : "outline"}
              size="sm"
              className="h-7 px-2 text-xs"
            >
              Custom
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 space-y-3" align="start">
            <p className="text-xs font-semibold">Custom minute range</p>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                inputMode="numeric"
                placeholder="From"
                className="h-8"
                value={filters.minuteFrom ?? ""}
                onChange={(e) =>
                  store.actions.patchFilters({
                    minuteFrom: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
              <span className="text-xs text-muted-foreground">to</span>
              <Input
                type="number"
                inputMode="numeric"
                placeholder="To"
                className="h-8"
                value={filters.minuteTo ?? ""}
                onChange={(e) =>
                  store.actions.patchFilters({
                    minuteTo: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-full text-xs"
              onClick={() =>
                store.actions.patchFilters({ minuteFrom: null, minuteTo: null, periods: [] })
              }
            >
              Clear time filter
            </Button>
          </PopoverContent>
        </Popover>
      </div>

      <div className="flex items-center gap-1.5">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 max-w-[16rem] justify-start">
              <Users className="mr-1.5 h-4 w-4 shrink-0" />
              <span className="truncate text-xs">{playerLabel}</span>
              {filters.playerIds.length > 0 && (
                <Badge variant="secondary" className="ml-1.5 h-5 px-1.5 tabular-nums">
                  {filters.playerIds.length}
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-0" align="end">
            <div className="flex flex-wrap gap-1 border-b p-2.5">
              <button
                type="button"
                className="h-6 rounded-md bg-muted/60 px-2 text-[11px] font-medium hover:bg-muted"
                onClick={() => store.actions.patchFilters({ playerIds: [] })}
              >
                Entire Team
              </button>
              {POSITION_GROUPS.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  className="h-6 rounded-md bg-muted/60 px-2 text-[11px] font-medium hover:bg-muted"
                  onClick={() => applyGroup(g.test)}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <div className="border-b p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search player or number…"
                  className="h-8 pl-7 text-xs"
                />
              </div>
            </div>
            <ScrollArea className="h-64">
              <div className="p-1.5">
                {visibleRoster.length === 0 && (
                  <p className="p-3 text-center text-xs text-muted-foreground">No players match.</p>
                )}
                {visibleRoster.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => store.actions.toggleFilterValue("playerIds", r.id)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                      selected.has(r.id) ? "bg-primary/10 text-primary" : "hover:bg-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums",
                        selected.has(r.id)
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {r.jersey_number ?? "-"}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{r.full_name}</span>
                    <span className="shrink-0 text-[10px] uppercase text-muted-foreground">
                      {r.primary_position ?? ""}
                    </span>
                    {selected.has(r.id) && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                ))}
              </div>
            </ScrollArea>
          </PopoverContent>
        </Popover>


        {(filters.playerIds.length > 0 || timeKey !== "all") && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs"
            onClick={() =>
              store.actions.patchFilters({
                playerIds: [],
                periods: [],
                minuteFrom: null,
                minuteTo: null,
              })
            }
          >
            <X className="mr-1 h-3.5 w-3.5" /> Reset
          </Button>
        )}
      </div>
    </div>
  );
}
