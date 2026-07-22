import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EVENT_DEF_MAP, type MatchOutcome } from "@/lib/matches/event-schema";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { PendingEvent } from "./tagging-store";
import type { SquadRow } from "@/lib/matches.functions";

export function EventDetailsForm({
  pending,
  squad,
  roster,
  onChange,
  onSave,
  onCancel,
  saving,
}: {
  pending: PendingEvent;
  squad: SquadRow[];
  roster: RosterPlayer[];
  onChange: (patch: Partial<PendingEvent>) => void;
  onSave: () => void;
  onCancel: () => void;
  saving?: boolean;
}) {
  const def = EVENT_DEF_MAP[pending.eventType];
  if (!def) return null;
  const rosterMap = new Map(roster.map((r) => [r.id, r]));
  const players = squad.map((s) => ({ s, p: rosterMap.get(s.player_id)! })).filter((x) => x.p);

  const canSave =
    (!def.needsPlayer || pending.playerId) &&
    (!def.needsStart || pending.xStart != null) &&
    (!def.needsEnd || pending.xEnd != null) &&
    (!def.needsReceiver || pending.relatedPlayerId);

  return (
    <div className="flex flex-col gap-3 border-t p-3">
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold uppercase text-muted-foreground">Event details</div>
        <span className={`rounded-md border px-2 py-0.5 text-xs ${def.colorClass}`}>{def.label}</span>
      </div>

      {def.outcomes.length > 1 && (
        <div className="space-y-1">
          <label className="text-xs font-medium">Outcome</label>
          <div className="flex gap-1">
            {def.outcomes.map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => onChange({ outcome: o })}
                className={`flex-1 rounded-md border px-2 py-1 text-xs capitalize transition ${
                  pending.outcome === o
                    ? o === "successful" ? "bg-emerald-500/20 border-emerald-500/40" :
                      o === "unsuccessful" ? "bg-red-500/20 border-red-500/40" :
                      "bg-blue-500/20 border-blue-500/40"
                    : "bg-muted hover:bg-muted/70"
                }`}
              >
                {o}
              </button>
            ))}
          </div>
        </div>
      )}

      {def.needsReceiver && (
        <div className="space-y-1">
          <label className="text-xs font-medium">Receiver *</label>
          <Select value={pending.relatedPlayerId ?? ""} onValueChange={(v) => onChange({ relatedPlayerId: v })}>
            <SelectTrigger className="h-8"><SelectValue placeholder="Choose receiver" /></SelectTrigger>
            <SelectContent>
              {players.filter((x) => x.p.id !== pending.playerId).map(({ p }) => (
                <SelectItem key={p.id} value={p.id}>#{p.jersey_number ?? "-"} {p.full_name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
        {def.needsStart && <div>Start: {pending.xStart != null ? `${pending.xStart},${pending.yStart}` : "—"}</div>}
        {def.needsEnd && <div>End: {pending.xEnd != null ? `${pending.xEnd},${pending.yEnd}` : "—"}</div>}
      </div>

      <div className="flex gap-2">
        <Button size="sm" onClick={onSave} disabled={!canSave || saving} className="flex-1">Save (Enter)</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

export function defaultOutcome(eventType: string): MatchOutcome {
  const def = EVENT_DEF_MAP[eventType];
  return def?.outcomes[0] ?? "neutral";
}
