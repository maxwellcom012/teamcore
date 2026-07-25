// Advanced filter panel — player, receiver, team side, outcome, period,
// possession, minute range, bookmarks-only, notes-only, and free text.
// Every value here is combined with AND semantics (multiple filters
// narrow the result); values inside a single field are OR (any match).

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Search, X } from "lucide-react";
import { EVENT_DEFS } from "@/lib/matches/event-schema";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { WorkspaceStoreApi } from "./workspace-store";

const OUTCOMES = ["successful", "unsuccessful", "neutral"] as const;
const TEAMS = ["own", "opponent", "contested"] as const;
const PERIODS = [
  { k: "first_half", label: "1H" },
  { k: "second_half", label: "2H" },
  { k: "extra_time_first", label: "ET1" },
  { k: "extra_time_second", label: "ET2" },
  { k: "penalties", label: "Pen" },
];

export function FilterPanel({
  store,
  roster,
  possessions,
}: {
  store: WorkspaceStoreApi;
  roster: RosterPlayer[];
  possessions: Array<{ id: string; index: number; team: string }>;
}) {
  const { state, actions } = store;
  const { filters } = state;
  const [playerQuery, setPlayerQuery] = useState("");

  const filteredRoster = useMemo(() => {
    const q = playerQuery.trim().toLowerCase();
    if (!q) return roster.slice(0, 30);
    return roster
      .filter(
        (r) => r.full_name.toLowerCase().includes(q) || String(r.jersey_number ?? "").includes(q),
      )
      .slice(0, 30);
  }, [roster, playerQuery]);

  return (
    <div className="flex flex-col gap-3 text-xs">
      {/* Search */}
      <div>
        <label className="mb-1 block font-semibold uppercase tracking-wide text-muted-foreground">
          Search
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.search}
            onChange={(e) => actions.patchFilters({ search: e.target.value })}
            placeholder="Player, minute, type, notes…"
            className="h-8 pl-7"
          />
        </div>
      </div>

      {/* Team / side */}
      <ChipGroup
        label="Team"
        options={TEAMS.map((t) => ({ v: t, label: cap(t) }))}
        active={filters.teams}
        onToggle={(v) => actions.toggleFilterValue("teams", v)}
      />

      {/* Outcome */}
      <ChipGroup
        label="Outcome"
        options={OUTCOMES.map((t) => ({ v: t, label: cap(t) }))}
        active={filters.outcomes}
        onToggle={(v) => actions.toggleFilterValue("outcomes", v)}
      />

      {/* Period */}
      <ChipGroup
        label="Period"
        options={PERIODS.map((p) => ({ v: p.k, label: p.label }))}
        active={filters.periods}
        onToggle={(v) => actions.toggleFilterValue("periods", v)}
      />

      {/* Minute range */}
      <div>
        <label className="mb-1 block font-semibold uppercase tracking-wide text-muted-foreground">
          Minute range
        </label>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={0}
            max={130}
            value={filters.minuteFrom ?? ""}
            onChange={(e) =>
              actions.patchFilters({
                minuteFrom: e.target.value === "" ? null : Number(e.target.value),
              })
            }
            placeholder="from"
            className="h-8 w-20"
          />
          <span className="text-muted-foreground">→</span>
          <Input
            type="number"
            min={0}
            max={130}
            value={filters.minuteTo ?? ""}
            onChange={(e) =>
              actions.patchFilters({
                minuteTo: e.target.value === "" ? null : Number(e.target.value),
              })
            }
            placeholder="to"
            className="h-8 w-20"
          />
        </div>
      </div>

      {/* Player filter */}
      <div>
        <label className="mb-1 block font-semibold uppercase tracking-wide text-muted-foreground">
          Players (actor)
        </label>
        <ActiveIds
          ids={filters.playerIds}
          roster={roster}
          onRemove={(id) => actions.toggleFilterValue("playerIds", id)}
        />
        <Input
          value={playerQuery}
          onChange={(e) => setPlayerQuery(e.target.value)}
          placeholder="Add player…"
          className="mt-1 h-8"
        />
        {playerQuery && (
          <div className="mt-1 max-h-32 overflow-y-auto rounded border">
            {filteredRoster.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  actions.toggleFilterValue("playerIds", r.id);
                  setPlayerQuery("");
                }}
                className="flex w-full items-center gap-2 px-2 py-1 text-left hover:bg-muted"
              >
                <span className="w-6 tabular-nums text-muted-foreground">
                  #{r.jersey_number ?? "–"}
                </span>
                <span className="truncate">{r.full_name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Possession filter */}
      <div>
        <label className="mb-1 block font-semibold uppercase tracking-wide text-muted-foreground">
          Possessions
        </label>
        <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
          {possessions.slice(-30).map((p) => {
            const active = filters.possessionIds.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => actions.toggleFilterValue("possessionIds", p.id)}
                className={
                  "rounded border px-1.5 py-0.5 text-[10px] " +
                  (active ? "border-primary bg-primary/10" : "hover:bg-muted")
                }
              >
                #{p.index} {p.team}
              </button>
            );
          })}
          {possessions.length === 0 && (
            <span className="text-muted-foreground">No possessions yet.</span>
          )}
        </div>
      </div>

      {/* Bookmarks / notes toggle */}
      <div className="flex flex-col gap-2 rounded border bg-card/40 p-2">
        <label className="flex items-center gap-2">
          <Checkbox
            checked={filters.bookmarkedOnly}
            onCheckedChange={(v) => actions.patchFilters({ bookmarkedOnly: !!v })}
          />
          <span>Bookmarked only ({state.bookmarks.length})</span>
        </label>
        <label className="flex items-center gap-2">
          <Checkbox
            checked={filters.notedOnly}
            onCheckedChange={(v) => actions.patchFilters({ notedOnly: !!v })}
          />
          <span>With notes only ({Object.keys(state.notes).length})</span>
        </label>
      </div>

      <div>
        <Button size="sm" variant="outline" onClick={actions.resetFilters} className="w-full">
          Reset all filters
        </Button>
      </div>
    </div>
  );
}

function ChipGroup({
  label,
  options,
  active,
  onToggle,
}: {
  label: string;
  options: { v: string; label: string }[];
  active: string[];
  onToggle: (v: string) => void;
}) {
  return (
    <div>
      <label className="mb-1 block font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </label>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => {
          const on = active.includes(o.v);
          return (
            <button
              key={o.v}
              type="button"
              onClick={() => onToggle(o.v)}
              className={
                "rounded border px-2 py-0.5 text-[11px] " +
                (on ? "border-primary bg-primary/10" : "hover:bg-muted")
              }
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ActiveIds({
  ids,
  roster,
  onRemove,
}: {
  ids: string[];
  roster: RosterPlayer[];
  onRemove: (id: string) => void;
}) {
  const rmap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  if (ids.length === 0) return null;
  return (
    <div className="mb-1 flex flex-wrap gap-1">
      {ids.map((id) => {
        const r = rmap.get(id);
        return (
          <Badge key={id} variant="secondary" className="gap-1 pr-1 text-[10px]">
            #{r?.jersey_number ?? "–"} {r?.full_name ?? id.slice(0, 6)}
            <button
              type="button"
              onClick={() => onRemove(id)}
              className="ml-0.5 rounded hover:bg-background/40"
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        );
      })}
    </div>
  );
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
