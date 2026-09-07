// Phase 14A.1 — Match Participation Editor
//
// Presentation-only editor for the Match Participation layer. Owns local
// draft state; delegates persistence to the caller via onSave.
//
// Substitutions are modelled as two participation rows: the outgoing player
// has minute_out set; the incoming player has minute_in set to the same
// minute (and minute_out = null if they stayed on until the end).
//
// Minutes played is computed here for preview only. The server recomputes
// and stores the authoritative value so it is never inferred later.

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { X, Plus } from "lucide-react";
import { computeMinutesPlayed } from "@/lib/matches.functions";
import {
  isOverridden,
  type DerivedParticipationRow,
} from "@/lib/matches/derived-participation";

export interface ParticipationRosterPlayer {
  id: string;
  full_name: string;
  jersey_number: number | null;
  primary_position: string | null;
}

export interface ParticipationSquadRow {
  id: string; // squad row id
  player_id: string;
  role: string; // starter | substitute | unused_sub
  position_code: string | null;
  is_captain: boolean;
}

export interface ParticipationDraft {
  player_id: string;
  squad_player_id: string | null;
  position: string | null;
  is_starter: boolean;
  minute_in: number;
  minute_out: number | null;
  is_captain: boolean;
  notes: string | null;
}

export interface ParticipationEditorProps {
  matchDuration: number; // full match duration in minutes (e.g. 90, 120 for ET)
  abandoned: boolean;
  roster: ParticipationRosterPlayer[];
  squad: ParticipationSquadRow[];
  initial: ParticipationDraft[];
  saving?: boolean;
  onSave: (entries: ParticipationDraft[]) => void;
  /** Minutes measured from the workspace (starters, substitutions, red cards). */
  derived?: DerivedParticipationRow[];
  /** Where the match length came from, e.g. "From the attached video length". */
  lengthLabel?: string;
}

/** Seed a participation draft from the saved squad when none exists yet. */
function seedFromSquad(
  squad: ParticipationSquadRow[],
  matchDuration: number,
): ParticipationDraft[] {
  return squad
    .filter((s) => s.role === "starter" || s.role === "substitute")
    .map((s) => {
      const isStarter = s.role === "starter";
      return {
        player_id: s.player_id,
        squad_player_id: s.id,
        position: s.position_code,
        is_starter: isStarter,
        minute_in: isStarter ? 0 : 0,
        // Starters play until the end unless subbed off; bench players start
        // as unused (minute_in = minute_out = 0) — coach adjusts on sub-on.
        minute_out: isStarter ? matchDuration : 0,
        is_captain: s.is_captain,
        notes: null,
      } satisfies ParticipationDraft;
    });
}

export function ParticipationEditor({
  matchDuration,
  abandoned,
  roster,
  squad,
  initial,
  saving,
  onSave,
  derived = [],
  lengthLabel,
}: ParticipationEditorProps) {
  const [entries, setEntries] = useState<ParticipationDraft[]>(() =>
    initial.length ? initial : derived.length ? derived : seedFromSquad(squad, matchDuration),
  );

  // If server-side data arrives after mount, only overwrite when local state
  // is still empty — never clobber user edits.
  useEffect(() => {
    if (entries.length === 0 && (initial.length || derived.length || squad.length)) {
      setEntries(
        initial.length ? initial : derived.length ? derived : seedFromSquad(squad, matchDuration),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.length, derived.length, squad.length]);

  const derivedByPlayer = useMemo(() => {
    const m = new Map<string, DerivedParticipationRow>();
    for (const d of derived) m.set(d.player_id, d);
    return m;
  }, [derived]);

  const rosterById = useMemo(() => {
    const m = new Map<string, ParticipationRosterPlayer>();
    for (const r of roster) m.set(r.id, r);
    return m;
  }, [roster]);

  const availablePlayers = useMemo(
    () => roster.filter((r) => !entries.some((e) => e.player_id === r.id)),
    [roster, entries],
  );

  function update(index: number, patch: Partial<ParticipationDraft>) {
    setEntries((prev) => prev.map((e, i) => (i === index ? { ...e, ...patch } : e)));
  }
  function remove(index: number) {
    setEntries((prev) => prev.filter((_, i) => i !== index));
  }
  function addRow(playerId: string) {
    const p = rosterById.get(playerId);
    if (!p) return;
    setEntries((prev) => [
      ...prev,
      {
        player_id: playerId,
        squad_player_id: null,
        position: p.primary_position,
        is_starter: false,
        minute_in: 0,
        minute_out: 0,
        is_captain: false,
        notes: null,
      },
    ]);
  }

  const starters = entries.filter((e) => e.is_starter).length;
  const totalMinutes = entries.reduce(
    (sum, e) => sum + computeMinutesPlayed(e.minute_in, e.minute_out, matchDuration),
    0,
  );

  function handleSave() {
    // Sanity checks — non-fatal warnings via toast, but still allow save so
    // that unusual matches (abandoned, extra time, missing subs) are usable.
    for (const e of entries) {
      if (e.minute_out != null && e.minute_out < e.minute_in) {
        toast.error("A player has minute_out earlier than minute_in.");
        return;
      }
      if (e.minute_in > matchDuration) {
        toast.error("A player has minute_in beyond the match duration.");
        return;
      }
    }
    onSave(entries);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{entries.length} players</Badge>
        <Badge variant="outline">{starters} starters</Badge>
        <Badge variant="outline" title={lengthLabel}>
          Match length: {matchDuration}′
        </Badge>
        {abandoned && <Badge variant="destructive">Abandoned</Badge>}
        <Badge variant="secondary">Σ minutes: {totalMinutes}</Badge>
      </div>

      <div className="rounded-md border">
        <div className="grid grid-cols-12 gap-2 border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground">
          <div className="col-span-3">Player</div>
          <div className="col-span-2">Position</div>
          <div className="col-span-1 text-center">Starter</div>
          <div className="col-span-1 text-center">Capt.</div>
          <div className="col-span-1">Min in</div>
          <div className="col-span-1">Min out</div>
          <div className="col-span-1 text-center">Played</div>
          <div className="col-span-2 text-right">Actions</div>
        </div>
        {entries.length === 0 && (
          <div className="p-4 text-center text-sm text-muted-foreground">
            No participation records yet. Add players below or save the squad first.
          </div>
        )}
        {entries.map((e, i) => {
          const p = rosterById.get(e.player_id);
          const played = computeMinutesPlayed(e.minute_in, e.minute_out, matchDuration);
          return (
            <div
              key={`${e.player_id}-${i}`}
              className="grid grid-cols-12 items-center gap-2 border-b px-3 py-2 last:border-0"
            >
              <div className="col-span-3 min-w-0">
                <div className="truncate text-sm font-medium">
                  {p?.full_name ?? e.player_id}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  #{p?.jersey_number ?? "-"}
                  {isOverridden(e, derivedByPlayer.get(e.player_id)) && (
                    <Badge variant="outline" className="px-1 py-0 text-[10px]">
                      Manual
                    </Badge>
                  )}
                </div>
              </div>
              <div className="col-span-2">
                <Input
                  value={e.position ?? ""}
                  placeholder="e.g. CM"
                  onChange={(ev) => update(i, { position: ev.target.value || null })}
                />
              </div>
              <div className="col-span-1 flex justify-center">
                <Checkbox
                  checked={e.is_starter}
                  onCheckedChange={(v) =>
                    update(i, {
                      is_starter: Boolean(v),
                      minute_in: v ? 0 : e.minute_in,
                    })
                  }
                />
              </div>
              <div className="col-span-1 flex justify-center">
                <Checkbox
                  checked={e.is_captain}
                  onCheckedChange={(v) => update(i, { is_captain: Boolean(v) })}
                />
              </div>
              <div className="col-span-1">
                <Input
                  type="number"
                  min={0}
                  max={matchDuration}
                  value={e.minute_in}
                  onChange={(ev) =>
                    update(i, { minute_in: Math.max(0, Number(ev.target.value) || 0) })
                  }
                />
              </div>
              <div className="col-span-1">
                <Input
                  type="number"
                  min={0}
                  max={matchDuration}
                  placeholder="—"
                  value={e.minute_out ?? ""}
                  onChange={(ev) => {
                    const raw = ev.target.value;
                    update(i, {
                      minute_out: raw === "" ? null : Math.max(0, Number(raw) || 0),
                    });
                  }}
                />
              </div>
              <div className="col-span-1 text-center text-sm tabular-nums">{played}′</div>
              <div className="col-span-2 flex justify-end">
                <Button size="sm" variant="ghost" onClick={() => remove(i)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1 space-y-1.5">
          <Label>Add player</Label>
          <Select onValueChange={(v) => addRow(v)}>
            <SelectTrigger>
              <SelectValue placeholder="Pick a player…" />
            </SelectTrigger>
            <SelectContent>
              {availablePlayers.length === 0 && (
                <div className="p-2 text-xs text-muted-foreground">
                  All roster players already included.
                </div>
              )}
              {availablePlayers.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  #{p.jersey_number ?? "-"} {p.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          variant="outline"
          onClick={() =>
            setEntries(derived.length ? derived : seedFromSquad(squad, matchDuration))
          }
          disabled={squad.length === 0 && derived.length === 0}
        >
          <Plus className="mr-1 h-4 w-4" />{" "}
          {derived.length ? "Use measured minutes" : "Reset from Squad"}
        </Button>
        <Button onClick={handleSave} disabled={saving}>
          Save Participation
        </Button>
      </div>
    </div>
  );
}
