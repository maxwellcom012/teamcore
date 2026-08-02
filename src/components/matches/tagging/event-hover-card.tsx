import { outcomeLabel } from "@/lib/matches/outcome-labels";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { OverlayEvent } from "./event-selection";

// Lightweight card rendered as absolutely-positioned HTML above the pitch.
// Uses pointer-events-none so it never steals hover from the glyph itself.

export function EventHoverCard({
  event,
  x,
  y,
  roster,
}: {
  event: OverlayEvent;
  x: number; // 0-100 pitch units
  y: number; // 0-100 pitch units
  roster: Map<string, RosterPlayer>;
}) {
  const def = EVENT_DEF_MAP[event.event_type];
  const player = event.player_id ? roster.get(event.player_id) : null;
  const receiver = event.related_player_id ? roster.get(event.related_player_id) : null;

  // Flip to the other side of the anchor when near the right edge.
  const rightAnchored = x > 60;
  const style: React.CSSProperties = {
    left: `${x}%`,
    top: `${y}%`,
    transform: `translate(${rightAnchored ? "calc(-100% - 8px)" : "8px"}, -50%)`,
  };

  return (
    <div
      className="pointer-events-none absolute z-20 min-w-[180px] max-w-[240px] rounded-md border bg-popover px-2 py-1.5 text-[11px] text-popover-foreground shadow-lg"
      style={style}
    >
      <div className="mb-1 flex items-center gap-1.5">
        <span
          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${def?.colorClass ?? ""}`}
        >
          {def?.label ?? event.event_type}
        </span>
        <span className="text-[10px] uppercase text-muted-foreground">
          {outcomeLabel(event.event_type, event.outcome)}
        </span>
      </div>
      <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
        <span className="text-muted-foreground">Player</span>
        <span className="truncate font-medium">{player?.full_name ?? "—"}</span>
        {receiver && (
          <>
            <span className="text-muted-foreground">Receiver</span>
            <span className="truncate font-medium">{receiver.full_name}</span>
          </>
        )}
        <span className="text-muted-foreground">Minute</span>
        <span className="font-mono tabular-nums">
          {String(event.minute).padStart(2, "0")}:{String(event.second).padStart(2, "0")}
        </span>
        {event.period && (
          <>
            <span className="text-muted-foreground">Period</span>
            <span className="truncate">{event.period.replace(/_/g, " ")}</span>
          </>
        )}
        {event.tags && event.tags.length > 0 && (
          <>
            <span className="text-muted-foreground">Tags</span>
            <span className="truncate">{event.tags.join(", ")}</span>
          </>
        )}
      </div>
    </div>
  );
}
