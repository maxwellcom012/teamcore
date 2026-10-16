import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FORMATIONS, getFormation } from "@/components/matches/tagging/formations";
import { PlayerPhoto } from "@/components/players/player-photo";
import { Crown, X } from "lucide-react";

export interface RosterPlayer {
  id: string;
  full_name: string;
  jersey_number: number | null;
  primary_position: string | null;
  photo_path: string | null;
}

export interface SquadEntry {
  player_id: string;
  role: "starter" | "substitute" | "unused_sub";
  shirt_number: number | null;
  position_code: string | null;
  is_captain: boolean;
}

export function SquadPicker({
  roster,
  initialEntries,
  formationKey,
  onFormationChange,
  onSave,
  saving,
}: {
  roster: RosterPlayer[];
  initialEntries: SquadEntry[];
  formationKey: string;
  onFormationChange: (k: string) => void;
  onSave: (entries: SquadEntry[]) => void;
  saving?: boolean;
}) {
  const [entries, setEntries] = useState<SquadEntry[]>(initialEntries);
  const [query, setQuery] = useState("");

  const formation = getFormation(formationKey);
  const starterEntries = entries.filter((e) => e.role === "starter");
  const benchEntries = entries.filter((e) => e.role === "substitute");

  const filteredRoster = useMemo(() => {
    const q = query.trim().toLowerCase();
    return roster.filter(
      (p) =>
        !entries.some((e) => e.player_id === p.id) &&
        (!q || p.full_name.toLowerCase().includes(q) || String(p.jersey_number ?? "").includes(q)),
    );
  }, [roster, entries, query]);

  function addStarter(playerId: string, slotCode: string) {
    if (starterEntries.length >= 11) {
      toast.error("Starting XI is full");
      return;
    }
    const p = roster.find((r) => r.id === playerId);
    setEntries((prev) => [
      ...prev.filter((e) => e.player_id !== playerId),
      {
        player_id: playerId,
        role: "starter",
        position_code: slotCode,
        shirt_number: p?.jersey_number ?? null,
        is_captain: false,
      },
    ]);
  }
  function addBench(playerId: string) {
    const p = roster.find((r) => r.id === playerId);
    setEntries((prev) => [
      ...prev.filter((e) => e.player_id !== playerId),
      {
        player_id: playerId,
        role: "substitute",
        position_code: p?.primary_position ?? null,
        shirt_number: p?.jersey_number ?? null,
        is_captain: false,
      },
    ]);
  }
  function remove(playerId: string) {
    setEntries((prev) => prev.filter((e) => e.player_id !== playerId));
  }
  function setCaptain(playerId: string) {
    setEntries((prev) => prev.map((e) => ({ ...e, is_captain: e.player_id === playerId })));
  }

  function playerFor(id: string) {
    return roster.find((r) => r.id === id);
  }

  function handleSave() {
    if (starterEntries.length !== 11) {
      toast.error(`Starting XI must have 11 players (currently ${starterEntries.length}).`);
      return;
    }
    if (!entries.some((e) => e.is_captain)) {
      toast.error("Please assign a captain.");
      return;
    }
    onSave(entries);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      {/* Left — roster */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Roster</h3>
          <Badge variant="outline">{filteredRoster.length} available</Badge>
        </div>
        <Input
          placeholder="Search player…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="max-h-[520px] overflow-y-auto rounded-md border">
          {filteredRoster.map((p) => (
            <div key={p.id} className="flex items-center gap-2 border-b px-3 py-2 last:border-0">
              <PlayerPhoto path={p.photo_path} fallbackText={p.full_name} className="h-8 w-8" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{p.full_name}</div>
                <div className="text-xs text-muted-foreground">
                  #{p.jersey_number ?? "-"} · {p.primary_position ?? "-"}
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => addBench(p.id)}>
                Bench
              </Button>
            </div>
          ))}
          {filteredRoster.length === 0 && (
            <div className="p-4 text-center text-sm text-muted-foreground">No players.</div>
          )}
        </div>
      </div>

      {/* Right — pitch + bench */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Formation</span>
            <Select value={formationKey} onValueChange={onFormationChange}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FORMATIONS.map((f) => (
                  <SelectItem key={f.key} value={f.key}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-2">
            <Badge>{starterEntries.length}/11 Starters</Badge>
            <Badge variant="outline">{benchEntries.length} Bench</Badge>
          </div>
        </div>

        <div className="relative mx-auto aspect-[3/4] w-full max-w-[min(100%,380px,calc((100vh-14rem)*0.75))] overflow-hidden rounded-2xl border border-border shadow-sm" style={{ background: "repeating-linear-gradient(180deg, var(--pitch-surface) 0 10%, var(--pitch-surface-2) 10% 20%)" }}>
          <PitchLines />
          {formation.slots.map((slot) => {
            const taken = starterEntries.find((e) => e.position_code === slot.code);
            const player = taken ? playerFor(taken.player_id) : null;
            return (
              <div
                key={slot.code}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${100 - slot.y}%`, top: `${100 - slot.x}%` }}
              >
                {player ? (
                  <div className="flex flex-col items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setCaptain(player.id)}
                      className="relative rounded-full ring-2 ring-[color:var(--pitch-line)] hover:ring-[color:var(--accent)]"
                    >
                      <PlayerPhoto
                        path={player.photo_path}
                        fallbackText={player.full_name}
                        className="h-8 w-8"
                      />
                      {taken?.is_captain && (
                        <Crown className="absolute -right-1 -top-1 h-4 w-4 fill-yellow-400 text-yellow-500 drop-shadow" />
                      )}
                    </button>
                    <div className="max-w-[80px] truncate rounded-full bg-background/90 px-1.5 text-[10px] font-semibold text-foreground">
                      {player.full_name.split(" ").slice(-1)[0]}
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(player.id)}
                      className="rounded-full bg-background/80 p-0.5 text-foreground hover:bg-destructive hover:text-destructive-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <SlotPicker
                    slot={slot.label}
                    roster={filteredRoster}
                    onPick={(pid) => addStarter(pid, slot.code)}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Bench */}
        <div>
          <h4 className="mb-2 text-sm font-semibold">Bench ({benchEntries.length})</h4>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {benchEntries.map((e) => {
              const p = playerFor(e.player_id);
              if (!p) return null;
              return (
                <div
                  key={e.player_id}
                  className="flex items-center gap-2 rounded-md border px-2 py-1.5"
                >
                  <PlayerPhoto path={p.photo_path} fallbackText={p.full_name} className="h-7 w-7" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium">{p.full_name}</div>
                    <div className="text-[10px] text-muted-foreground">
                      #{p.jersey_number ?? "-"}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCaptain(p.id)}
                    title="Set captain"
                    className="rounded p-0.5 hover:bg-muted"
                  >
                    <Crown
                      className={`h-3.5 w-3.5 ${e.is_captain ? "fill-yellow-400 text-yellow-500" : "text-muted-foreground"}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(e.player_id)}
                    className="rounded p-0.5 hover:bg-muted"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
            {benchEntries.length === 0 && (
              <div className="col-span-full text-xs text-muted-foreground">
                Add players to the bench from the roster.
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={saving}>
            Save Squad
          </Button>
        </div>
      </div>
    </div>
  );
}

function PitchLines() {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full text-[color:var(--pitch-line)]"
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
      <rect
        x="25"
        y="1"
        width="50"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.3"
      />
      <rect
        x="25"
        y="83"
        width="50"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.3"
      />
    </svg>
  );
}

function SlotPicker({
  slot,
  roster,
  onPick,
}: {
  slot: string;
  roster: RosterPlayer[];
  onPick: (id: string) => void;
}) {
  return (
    <Select onValueChange={onPick}>
      <SelectTrigger className="h-8 w-16 border-dashed bg-black/30 text-white text-xs">
        <SelectValue placeholder={slot} />
      </SelectTrigger>
      <SelectContent>
        {roster.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            #{p.jersey_number ?? "-"} {p.full_name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
