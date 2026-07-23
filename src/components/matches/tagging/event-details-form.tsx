import { useMemo, useState } from "react";
import { Check, Circle, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { EVENT_DEF_MAP, type MatchOutcome } from "@/lib/matches/event-schema";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { PendingEvent } from "./tagging-store";
import type { SquadRow } from "@/lib/matches.functions";
import { cn } from "@/lib/utils";

interface Step {
  key: string;
  label: string;
  done: boolean;
  required: boolean;
}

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
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  const players = useMemo(
    () => squad.map((s) => ({ s, p: rosterMap.get(s.player_id)! })).filter((x) => x.p),
    [squad, rosterMap],
  );
  const [recvQuery, setRecvQuery] = useState("");
  const [recvOpen, setRecvOpen] = useState(false);

  if (!def) return null;

  const canSave =
    (!def.needsPlayer || pending.playerId) &&
    (!def.needsStart || pending.xStart != null) &&
    (!def.needsEnd || pending.xEnd != null) &&
    (!def.needsReceiver || pending.relatedPlayerId);

  const steps: Step[] = [];
  if (def.needsPlayer) steps.push({ key: "player", label: "Player", done: !!pending.playerId, required: true });
  if (def.needsStart) steps.push({ key: "start", label: "Start", done: pending.xStart != null, required: true });
  if (def.needsEnd) steps.push({ key: "end", label: "End", done: pending.xEnd != null, required: true });
  if (def.needsReceiver) steps.push({ key: "receiver", label: "Receiver", done: !!pending.relatedPlayerId, required: true });
  steps.push({ key: "save", label: "Save", done: false, required: true });

  const receiverPlayer = pending.relatedPlayerId ? rosterMap.get(pending.relatedPlayerId) : null;
  const receiverList = players
    .filter((x) => x.p.id !== pending.playerId)
    .filter(({ p }) => {
      const q = recvQuery.trim().toLowerCase();
      if (!q) return true;
      return p.full_name.toLowerCase().includes(q) || String(p.jersey_number ?? "").includes(q);
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col border-t">
      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto p-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-semibold uppercase text-muted-foreground">Event details</div>
          <span className={cn("rounded-md border px-2 py-0.5 text-xs", def.colorClass)}>{def.label}</span>
        </div>

        {/* Progress indicator */}
        <div className="mt-3 rounded-md border bg-muted/40 p-2">
          <div className="mb-1 text-[10px] font-semibold uppercase text-muted-foreground">
            Progress · {def.label}
          </div>
          <ol className="space-y-1">
            {steps.map((st) => (
              <li key={st.key} className="flex items-center gap-2 text-xs">
                {st.done ? (
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white">
                    <Check className="h-3 w-3" />
                  </span>
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground" />
                )}
                <span className={cn(st.done ? "text-foreground line-through decoration-muted-foreground/50" : "text-foreground/80")}>
                  {st.label}
                </span>
              </li>
            ))}
          </ol>
        </div>

        {def.outcomes.length > 1 && (
          <div className="mt-3 space-y-1">
            <label className="text-xs font-medium">Outcome</label>
            <div className="flex gap-1">
              {def.outcomes.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => onChange({ outcome: o })}
                  className={cn(
                    "flex-1 rounded-md border px-2 py-1 text-xs capitalize transition",
                    pending.outcome === o
                      ? o === "successful" ? "border-emerald-500/40 bg-emerald-500/20"
                        : o === "unsuccessful" ? "border-red-500/40 bg-red-500/20"
                        : "border-blue-500/40 bg-blue-500/20"
                      : "bg-muted hover:bg-muted/70",
                  )}
                >
                  {o}
                </button>
              ))}
            </div>
          </div>
        )}

        {def.needsReceiver && (
          <div className="mt-3 space-y-1">
            <label className="text-xs font-medium">Receiver *</label>
            <Popover open={recvOpen} onOpenChange={setRecvOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="flex h-9 w-full items-center justify-between rounded-md border bg-background px-2 text-left text-xs hover:bg-muted/50"
                >
                  <span className={cn("truncate", !receiverPlayer && "text-muted-foreground")}>
                    {receiverPlayer
                      ? `#${receiverPlayer.jersey_number ?? "-"} ${receiverPlayer.full_name}`
                      : "Choose receiver"}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                side="left"
                sideOffset={8}
                className="w-72 p-0"
              >
                <div className="border-b p-2">
                  <Input
                    autoFocus
                    placeholder="Search receiver…"
                    value={recvQuery}
                    onChange={(e) => setRecvQuery(e.target.value)}
                    className="h-8"
                  />
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {receiverList.map(({ s, p }) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        onChange({ relatedPlayerId: p.id });
                        setRecvOpen(false);
                        setRecvQuery("");
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 border-b px-2 py-1.5 text-left text-xs hover:bg-muted",
                        pending.relatedPlayerId === p.id && "bg-primary/10",
                      )}
                    >
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border bg-background text-[11px] font-semibold tabular-nums">
                        {p.jersey_number ?? "?"}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{p.full_name}</span>
                      <span className="text-[10px] uppercase text-muted-foreground">{p.primary_position ?? ""}</span>
                    </button>
                  ))}
                  {receiverList.length === 0 && (
                    <div className="p-3 text-xs text-muted-foreground">No matching players.</div>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
          {def.needsStart && (
            <div className="rounded border px-2 py-1">
              <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-red-500 align-middle" />
              Start: {pending.xStart != null ? `${pending.xStart}, ${pending.yStart}` : "—"}
            </div>
          )}
          {def.needsEnd && (
            <div className="rounded border px-2 py-1">
              <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-yellow-400 align-middle" />
              End: {pending.xEnd != null ? `${pending.xEnd}, ${pending.yEnd}` : "—"}
            </div>
          )}
        </div>
      </div>

      {/* Sticky footer — save always visible */}
      <div className="sticky bottom-0 z-10 flex items-center gap-2 border-t bg-background/95 p-2 backdrop-blur">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" onClick={onSave} disabled={!canSave || saving} className="flex-1">
          {saving ? "Saving…" : "Save (Enter)"}
        </Button>
      </div>
    </div>
  );
}

export function defaultOutcome(eventType: string): MatchOutcome {
  const def = EVENT_DEF_MAP[eventType];
  return def?.outcomes[0] ?? "neutral";
}
