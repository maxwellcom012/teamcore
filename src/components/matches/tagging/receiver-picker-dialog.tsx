import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LayoutGrid, List, Search } from "lucide-react";
import { getFormation } from "./formations";
import { cn } from "@/lib/utils";
import type { SquadRow } from "@/lib/matches.functions";
import type { RosterPlayer } from "@/components/matches/squad-picker";

/**
 * Big, keyboard-friendly receiver picker. Shows all teammates on a formation
 * pitch (like Wyscout / StatsBomb) plus a searchable list, so analysts can
 * pick a pass receiver in a single click without cramping the sidebar.
 */
export function ReceiverPickerDialog({
  open,
  onOpenChange,
  squad,
  roster,
  formationKey,
  excludePlayerId,
  selectedId,
  onSelect,
  recentIds = [],
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  squad: SquadRow[];
  roster: RosterPlayer[];
  formationKey: string;
  excludePlayerId?: string | null;
  selectedId?: string | null;
  onSelect: (id: string) => void;
  recentIds?: string[];
}) {
  const [view, setView] = useState<"formation" | "list">("formation");
  const [query, setQuery] = useState("");
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  const formation = getFormation(formationKey);
  const starters = squad.filter((s) => s.role === "starter");
  const bench = squad.filter((s) => s.role === "substitute");

  const listPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return squad
      .map((s) => ({ s, p: rosterMap.get(s.player_id) }))
      .filter(({ p }) => !!p && p.id !== excludePlayerId)
      .filter(({ p }) => !q || p!.full_name.toLowerCase().includes(q) || String(p!.jersey_number ?? "").includes(q));
  }, [squad, rosterMap, query, excludePlayerId]);

  function pick(id: string) {
    onSelect(id);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle className="text-base">Select receiver</DialogTitle>
            <div className="inline-flex rounded-md border p-0.5">
              <button
                type="button"
                onClick={() => setView("formation")}
                className={cn(
                  "inline-flex items-center gap-1 rounded px-2 py-1 text-xs",
                  view === "formation" && "bg-primary text-primary-foreground",
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Pitch
              </button>
              <button
                type="button"
                onClick={() => setView("list")}
                className={cn(
                  "inline-flex items-center gap-1 rounded px-2 py-1 text-xs",
                  view === "list" && "bg-primary text-primary-foreground",
                )}
              >
                <List className="h-3.5 w-3.5" /> List
              </button>
            </div>
          </div>
        </DialogHeader>

        {recentIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 border-b bg-muted/30 px-4 py-2">
            <span className="mr-1 text-[10px] font-semibold uppercase text-muted-foreground">Recent</span>
            {recentIds.filter((id) => id !== excludePlayerId).map((id) => {
              const p = rosterMap.get(id);
              if (!p) return null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => pick(id)}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-xs transition",
                    selectedId === id ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
                  )}
                >
                  #{p.jersey_number ?? "-"} {shortName(p.full_name)}
                </button>
              );
            })}
          </div>
        )}

        {view === "formation" ? (
          <div className="p-4">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-md bg-gradient-to-b from-emerald-800 to-emerald-900">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-white/40">
                <rect x="1" y="1" width="98" height="98" fill="none" stroke="currentColor" strokeWidth="0.4" />
                <line x1="1" y1="50" x2="99" y2="50" stroke="currentColor" strokeWidth="0.3" />
                <circle cx="50" cy="50" r="9" fill="none" stroke="currentColor" strokeWidth="0.3" />
              </svg>
              {formation.slots.map((slot) => {
                const s = starters.find((x) => x.position_code === slot.code);
                const p = s ? rosterMap.get(s.player_id) : null;
                const isSelf = p?.id === excludePlayerId;
                if (!p) {
                  return (
                    <div
                      key={slot.code}
                      className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/30 px-2 py-1 text-[10px] text-white/60"
                      style={{ left: `${100 - slot.y}%`, top: `${100 - slot.x}%` }}
                    >
                      {slot.label}
                    </div>
                  );
                }
                return (
                  <button
                    key={slot.code}
                    type="button"
                    disabled={isSelf}
                    onClick={() => pick(p.id)}
                    className={cn(
                      "absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-md border-2 px-2 py-1 text-center shadow-md transition",
                      isSelf
                        ? "cursor-not-allowed border-red-500/60 bg-red-500/30 text-white/60"
                        : selectedId === p.id
                          ? "scale-110 border-yellow-400 bg-yellow-400 text-black"
                          : "border-white/80 bg-white/95 text-black hover:scale-110 hover:border-primary hover:bg-primary hover:text-primary-foreground",
                    )}
                    style={{ left: `${100 - slot.y}%`, top: `${100 - slot.x}%`, minWidth: 54 }}
                    title={isSelf ? "This is the passer" : `#${p.jersey_number ?? "?"} ${p.full_name}`}
                  >
                    <span className="text-sm font-bold tabular-nums leading-none">#{p.jersey_number ?? "?"}</span>
                    <span className="max-w-[68px] truncate text-[10px] font-medium leading-tight">{shortName(p.full_name)}</span>
                    <span className="text-[9px] uppercase leading-none opacity-70">{slot.label}</span>
                  </button>
                );
              })}
            </div>
            {bench.length > 0 && (
              <div className="mt-3">
                <div className="mb-1 text-[10px] font-semibold uppercase text-muted-foreground">Bench</div>
                <div className="flex flex-wrap gap-1.5">
                  {bench.map((s) => {
                    const p = rosterMap.get(s.player_id);
                    if (!p || p.id === excludePlayerId) return null;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => pick(p.id)}
                        className={cn(
                          "rounded border px-2 py-1 text-xs",
                          selectedId === p.id ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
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
          <div className="flex max-h-[70vh] flex-col">
            <div className="border-b p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  autoFocus
                  placeholder="Search by name or jersey…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-9 pl-8"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              {listPlayers.map(({ s, p }) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => pick(p!.id)}
                  className={cn(
                    "flex w-full items-center gap-3 border-b px-3 py-2 text-left text-sm hover:bg-muted",
                    selectedId === p!.id && "bg-primary/10",
                  )}
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border bg-background text-sm font-semibold tabular-nums">
                    {p!.jersey_number ?? "?"}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate font-medium">{p!.full_name}</span>
                    <span className="truncate text-[11px] uppercase text-muted-foreground">
                      {s.position_code ?? p!.primary_position ?? "—"} · {s.role === "starter" ? "XI" : "SUB"}
                    </span>
                  </span>
                </button>
              ))}
              {listPlayers.length === 0 && <div className="p-4 text-sm text-muted-foreground">No matching players.</div>}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function shortName(full: string) {
  const parts = full.split(" ");
  return parts[parts.length - 1];
}
