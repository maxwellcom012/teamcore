import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LayoutGrid, List, Clock } from "lucide-react";
import { getFormation } from "./formations";
import { cn } from "@/lib/utils";
import type { SquadRow } from "@/lib/matches.functions";
import type { RosterPlayer } from "@/components/matches/squad-picker";

export function PlayerSelector({
  squad,
  roster,
  formationKey,
  selectedId,
  recentIds,
  onSelect,
  viewMode,
  onViewModeChange,
}: {
  squad: SquadRow[];
  roster: RosterPlayer[];
  formationKey: string;
  selectedId: string | null;
  recentIds: string[];
  onSelect: (id: string) => void;
  viewMode: "formation" | "list";
  onViewModeChange: (m: "formation" | "list") => void;
}) {
  const [query, setQuery] = useState("");
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  const formation = getFormation(formationKey);

  const starters = squad.filter((s) => s.role === "starter");
  const bench = squad.filter((s) => s.role === "substitute");

  const listPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return squad
      .map((s) => ({ s, p: rosterMap.get(s.player_id) }))
      .filter(({ p }) => !!p)
      .filter(({ p }) => !q || p!.full_name.toLowerCase().includes(q) || String(p!.jersey_number ?? "").includes(q));
  }, [squad, rosterMap, query]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b p-2">
        <div className="text-xs font-semibold uppercase text-muted-foreground">Player</div>
        <div className="inline-flex rounded-md border p-0.5">
          <button type="button" className={cn("rounded px-2 py-1", viewMode === "formation" && "bg-primary text-primary-foreground")} onClick={() => onViewModeChange("formation")}>
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
          <button type="button" className={cn("rounded px-2 py-1", viewMode === "list" && "bg-primary text-primary-foreground")} onClick={() => onViewModeChange("list")}>
            <List className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Recent players */}
      {recentIds.length > 0 && (
        <div className="border-b p-2">
          <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase text-muted-foreground">
            <Clock className="h-3 w-3" /> Recent
          </div>
          <div className="flex flex-wrap gap-1">
            {recentIds.map((id) => {
              const p = rosterMap.get(id);
              if (!p) return null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelect(id)}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-xs transition",
                    selectedId === id ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/70"
                  )}
                >
                  #{p.jersey_number ?? "-"} {shortName(p.full_name)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === "formation" ? (
        <div className="relative flex-1 overflow-hidden bg-gradient-to-b from-emerald-800 to-emerald-900">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-white/40">
            <rect x="1" y="1" width="98" height="98" fill="none" stroke="currentColor" strokeWidth="0.4" />
            <line x1="1" y1="50" x2="99" y2="50" stroke="currentColor" strokeWidth="0.3" />
            <circle cx="50" cy="50" r="9" fill="none" stroke="currentColor" strokeWidth="0.3" />
          </svg>
          {formation.slots.map((slot) => {
            const s = starters.find((x) => x.position_code === slot.code);
            const p = s ? rosterMap.get(s.player_id) : null;
            if (!s || !p) return (
              <div key={slot.code} className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/30 px-2 py-1 text-[9px] text-white/70" style={{ left: `${100 - slot.y}%`, top: `${100 - slot.x}%` }}>{slot.label}</div>
            );
            return (
              <button
                key={slot.code}
                type="button"
                onClick={() => onSelect(p.id)}
                className={cn(
                  "absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 px-2 py-1 text-[10px] font-semibold shadow-sm transition",
                  selectedId === p.id ? "border-yellow-400 bg-yellow-400 text-black" : "border-white bg-white/90 text-black hover:bg-white"
                )}
                style={{ left: `${100 - slot.y}%`, top: `${100 - slot.x}%` }}
                title={p.full_name}
              >
                {p.jersey_number ?? shortName(p.full_name)}
              </button>
            );
          })}
          {bench.length > 0 && (
            <div className="absolute inset-x-0 bottom-0 flex flex-wrap gap-1 border-t border-white/20 bg-black/40 p-1.5">
              {bench.map((s) => {
                const p = rosterMap.get(s.player_id);
                if (!p) return null;
                return (
                  <button key={s.id} type="button" onClick={() => onSelect(p.id)}
                    className={cn("rounded px-1.5 py-0.5 text-[10px]", selectedId === p.id ? "bg-yellow-400 text-black" : "bg-white/90 text-black hover:bg-white")}>
                    #{p.jersey_number ?? "-"} {shortName(p.full_name)}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="border-b p-2">
            <Input placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} className="h-8" />
          </div>
          <div className="flex-1 overflow-y-auto">
            {listPlayers.map(({ s, p }) => (
              <button key={s.id} type="button" onClick={() => onSelect(p!.id)}
                className={cn("flex w-full items-center gap-2 border-b px-2 py-1.5 text-left text-sm hover:bg-muted",
                  selectedId === p!.id && "bg-primary/10")}>
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border bg-background text-xs font-semibold">
                  {p!.jersey_number ?? "?"}
                </span>
                <span className="min-w-0 flex-1 truncate">{p!.full_name}</span>
                <span className="text-[10px] uppercase text-muted-foreground">{s.role === "starter" ? "XI" : "SUB"}</span>
              </button>
            ))}
            {listPlayers.length === 0 && <div className="p-3 text-xs text-muted-foreground">No players.</div>}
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
