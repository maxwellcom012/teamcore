import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { ArrowRightLeft, LayoutGrid, List } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getFormation } from "./formations";
import { cn } from "@/lib/utils";
import type { SquadRow } from "@/lib/matches.functions";
import type { RosterPlayer } from "@/components/matches/squad-picker";

export interface PlayerStats {
  events: number;
  passes: number;
  recoveries: number;
  tackles: number;
  shots: number;
}

export function PlayerSelector({
  squad,
  roster,
  formationKey,
  selectedId,
  onSelect,
  viewMode,
  onViewModeChange,
  playerStats,
  activeSlots,
  availableSubstituteIds,
  onSubstitution,
}: {
  squad: SquadRow[];
  roster: RosterPlayer[];
  formationKey: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
  viewMode: "formation" | "list";
  onViewModeChange: (m: "formation" | "list") => void;
  playerStats?: Map<string, PlayerStats>;
  activeSlots?: Map<string, string>;
  availableSubstituteIds?: Set<string>;
  onSubstitution?: () => void;
}) {
  const [query, setQuery] = useState("");
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  const formation = getFormation(formationKey);

  const starters = squad.filter((s) => s.role === "starter");
  const bench = squad.filter(
    (s) => s.role === "substitute" && (!availableSubstituteIds || availableSubstituteIds.has(s.player_id)),
  );



  const listPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return squad
      .map((s) => ({ s, p: rosterMap.get(s.player_id) }))
      .filter(({ p }) => !!p)
      .filter(
        ({ p }) =>
          !q ||
          p!.full_name.toLowerCase().includes(q) ||
          String(p!.jersey_number ?? "").includes(q),
      );
  }, [squad, rosterMap, query]);

  function statFor(id: string): PlayerStats {
    return playerStats?.get(id) ?? { events: 0, passes: 0, recoveries: 0, tackles: 0, shots: 0 };
  }

  function renderHoverCard(p: RosterPlayer, positionCode: string | null) {
    const st = statFor(p.id);
    return (
      <HoverCardContent side="right" align="start" className="w-56 p-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border bg-background text-sm font-bold tabular-nums">
            {p.jersey_number ?? "?"}
          </span>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{p.full_name}</div>
            <div className="text-[10px] uppercase text-muted-foreground">
              {positionCode ?? p.primary_position ?? "—"}
            </div>
          </div>
        </div>
        <div className="mt-2 border-t pt-2 text-xs">
          <div className="mb-1 font-semibold">{st.events} Events</div>
          <ul className="space-y-0.5 text-muted-foreground">
            <li>{st.passes} Passes</li>
            <li>{st.recoveries} Recoveries</li>
            <li>{st.tackles} Tackles</li>
            <li>{st.shots} Shots</li>
          </ul>
        </div>
      </HoverCardContent>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b p-2">
        <div className="text-xs font-semibold uppercase text-muted-foreground">Player</div>
        <div className="flex items-center gap-1">
          {onSubstitution ? (
            <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-[10px]" onClick={onSubstitution}>
              <ArrowRightLeft className="h-3 w-3" /> Sub
            </Button>
          ) : null}
          <div className="inline-flex rounded-md border p-0.5">
          <button
            type="button"
            className={cn(
              "rounded px-2 py-1",
              viewMode === "formation" && "bg-primary text-primary-foreground",
            )}
            onClick={() => onViewModeChange("formation")}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className={cn(
              "rounded px-2 py-1",
              viewMode === "list" && "bg-primary text-primary-foreground",
            )}
            onClick={() => onViewModeChange("list")}
          >
            <List className="h-3.5 w-3.5" />
          </button>
          </div>
        </div>
      </div>

      {viewMode === "formation" ? (
        <div className="flex min-h-[300px] flex-1 flex-col overflow-hidden">
          <div className="relative min-h-[230px] flex-1 overflow-hidden bg-gradient-to-b from-emerald-800 to-emerald-900">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full text-white/40"
            >
              <rect
                x="1"
                y="1"
                width="98"
                height="98"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.4"
              />
              <line x1="1" y1="50" x2="99" y2="50" stroke="currentColor" strokeWidth="0.3" />
              <circle cx="50" cy="50" r="9" fill="none" stroke="currentColor" strokeWidth="0.3" />
            </svg>
            {formation.slots.map((slot) => {
              const fallback = starters.find((x) => x.position_code === slot.code);
              const activePlayerId = activeSlots?.get(slot.code) ?? fallback?.player_id ?? null;
              const p = activePlayerId ? rosterMap.get(activePlayerId) : null;
              const s = activePlayerId ? squad.find((row) => row.player_id === activePlayerId) : null;
              if (!s || !p) {
                return (
                  <div
                    key={slot.code}
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/30 px-2 py-1 text-[9px] text-white/70"
                    style={{ left: `${100 - slot.y}%`, top: `${100 - slot.x}%` }}
                  >
                    {slot.label}
                  </div>
                );
              }
              return (
                <HoverCard key={slot.code} openDelay={200} closeDelay={80}>
                  <HoverCardTrigger asChild>
                    <button
                      type="button"
                      onClick={() => onSelect(p.id)}
                      className={cn(
                        "absolute flex max-w-[58px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded border px-1 py-0.5 text-center leading-tight shadow-sm transition",
                        selectedId === p.id
                          ? "border-yellow-400 bg-yellow-400 text-black"
                          : "border-white/80 bg-white/90 text-black hover:bg-white",
                      )}
                      style={{ left: `${100 - slot.y}%`, top: `${100 - slot.x}%`, minWidth: 34 }}
                      title={`${p.jersey_number ?? ""} ${p.full_name} · ${slot.label}`}
                    >
                      <span className="text-[10px] font-bold tabular-nums leading-none">
                        #{p.jersey_number ?? "?"}
                      </span>
                      <span className="max-w-[50px] truncate text-[8px] font-medium leading-tight">
                        {shortName(p.full_name)}
                      </span>
                    </button>
                  </HoverCardTrigger>
                  {renderHoverCard(p, slot.label)}
                </HoverCard>
              );
            })}
          </div>

          {bench.length > 0 && (
             <div className="max-h-24 shrink-0 overflow-y-auto border-t bg-background p-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase text-muted-foreground">
                  Bench
                </span>
                <span className="text-[10px] text-muted-foreground">{bench.length}</span>
              </div>
               <div className="flex flex-wrap gap-1">
                {bench.map((s) => {
                  const p = rosterMap.get(s.player_id);
                  if (!p) return null;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelect(p.id)}
                      className={cn(
                         "rounded border px-1.5 py-0.5 text-[10px] transition",
                        selectedId === p.id
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-muted hover:bg-muted/70",
                      )}
                    >
                      #{p.jersey_number ?? "-"} {shortName(p.full_name)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="border-b p-2">
            <Input
              placeholder="Search…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8"
            />
          </div>
          <div className="flex-1 overflow-y-auto">
            {listPlayers.map(({ s, p }) => {
              const st = statFor(p!.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelect(p!.id)}
                  className={cn(
                    "flex w-full items-center gap-2 border-b px-2 py-1.5 text-left text-sm hover:bg-muted",
                    selectedId === p!.id && "bg-primary/10",
                  )}
                >
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border bg-background text-xs font-semibold tabular-nums">
                    {p!.jersey_number ?? "?"}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate text-sm">{p!.full_name}</span>
                    <span className="truncate text-[10px] uppercase text-muted-foreground">
                      {s.position_code ?? p!.primary_position ?? "—"} ·{" "}
                      {s.role === "starter" ? "XI" : "SUB"}
                    </span>
                  </span>
                  <span className="text-[10px] tabular-nums text-muted-foreground">
                    {st.events}ev
                  </span>
                </button>
              );
            })}
            {listPlayers.length === 0 && (
              <div className="p-3 text-xs text-muted-foreground">No players.</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function shortName(full: string) {
  const parts = full.split(" ");
  return parts[parts.length - 1];
}
