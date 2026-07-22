import { useMemo } from "react";
import { Trash2, MousePointerClick } from "lucide-react";
import { EVENT_DEF_MAP, POSSESSION_PHASE_MAP } from "@/lib/matches/event-schema";
import type { RosterPlayer } from "@/components/matches/squad-picker";

export interface TimelineEvent {
  id: string;
  event_type: string;
  outcome: string;
  minute: number;
  second: number;
  player_id: string | null;
  related_player_id: string | null;
  possession_id: string | null;
}

export interface TimelinePossession {
  id: string;
  team: string;
  phase: string;
  index: number;
}

export function EventTimeline({
  events,
  possessions,
  roster,
  onDelete,
  onJumpTo,
}: {
  events: TimelineEvent[];
  possessions: TimelinePossession[];
  roster: RosterPlayer[];
  onDelete: (id: string) => void;
  onJumpTo?: (minute: number, second: number) => void;
}) {
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  const possMap = useMemo(() => new Map(possessions.map((p) => [p.id, p])), [possessions]);

  // Group events by possession, preserving chronological order.
  const groups = useMemo(() => {
    const out: { possId: string | null; events: TimelineEvent[] }[] = [];
    for (const ev of events) {
      const last = out[out.length - 1];
      if (last && last.possId === ev.possession_id) last.events.push(ev);
      else out.push({ possId: ev.possession_id, events: [ev] });
    }
    return out;
  }, [events]);

  if (events.length === 0) {
    return <div className="p-4 text-center text-xs text-muted-foreground">No events yet. Pick an event from the palette to start tagging.</div>;
  }

  return (
    <div className="divide-y">
      {groups.map((g, gi) => {
        const p = g.possId ? possMap.get(g.possId) : null;
        const phase = p ? POSSESSION_PHASE_MAP[p.phase] : null;
        const color = phase?.color ?? "#666";
        return (
          <div key={gi} className="border-l-4 pl-2" style={{ borderLeftColor: color }}>
            <div className="flex items-center gap-2 bg-muted/50 px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />
              {p ? <>Poss #{p.index} · {p.team} · {phase?.label ?? p.phase}</> : <>Untracked possession</>}
              <span className="ml-auto normal-case">{g.events.length} events</span>
            </div>
            <div className="divide-y">
              {g.events.map((ev) => {
                const def = EVENT_DEF_MAP[ev.event_type];
                const player = ev.player_id ? rosterMap.get(ev.player_id) : null;
                const receiver = ev.related_player_id ? rosterMap.get(ev.related_player_id) : null;
                return (
                  <div key={ev.id} className="flex items-center gap-2 px-2 py-1 text-xs hover:bg-muted/40">
                    <button
                      type="button"
                      title="Jump to"
                      onClick={() => onJumpTo?.(ev.minute, ev.second)}
                      className="font-mono tabular-nums text-muted-foreground hover:text-foreground"
                    >
                      {String(ev.minute).padStart(2, "0")}:{String(ev.second).padStart(2, "0")}
                    </button>
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${def?.colorClass ?? ""}`}>
                      {def?.label ?? ev.event_type}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {player ? `${shortName(player.full_name)}` : "—"}
                      {receiver ? ` → ${shortName(receiver.full_name)}` : ""}
                    </span>
                    <span className="text-[10px] uppercase text-muted-foreground">{ev.outcome}</span>
                    <button
                      type="button"
                      onClick={() => onDelete(ev.id)}
                      className="rounded p-0.5 text-muted-foreground hover:bg-red-500/10 hover:text-red-500"
                      title="Delete"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                    <MousePointerClick className="hidden h-3 w-3 text-muted-foreground" />
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function shortName(full: string) {
  const parts = full.split(" ");
  return parts[parts.length - 1];
}
