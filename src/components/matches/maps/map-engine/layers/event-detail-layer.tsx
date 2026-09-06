// Event detail labels — the shared tooltip language used by the goalkeeper
// and set-piece maps.
//
// Presentation only: it reads what is already tagged on the event (minute,
// action label, stored result, whether a video moment exists) and never
// derives, defaults or invents anything. Untagged results simply do not
// print a result line.

import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import { outcomeLabel } from "@/lib/matches/outcome-labels";
import { touchPoint } from "../pitch-geometry";
import { useLayerContext } from "./layer-context";

/** True when this event carries the timing needed to open its clip. */
function hasClip(video_start_ms: number | null | undefined): boolean {
  return video_start_ms != null;
}

export function EventDetailLayer({
  anchor = "start",
  /** "active" = hovered/selected only (default, keeps dense maps readable). */
  show = "active",
}: {
  anchor?: "start" | "end" | "touch";
  show?: "active" | "all";
}) {
  const { events, roster, hoveredId, selectedIds } = useLayerContext();
  return (
    <g pointerEvents="none">
      {events.map((e) => {
        const active = hoveredId === e.id || selectedIds.has(e.id);
        if (show === "active" && !active) return null;

        const p =
          anchor === "touch"
            ? touchPoint(e)
            : anchor === "end" && e.x_end != null && e.y_end != null
              ? { x: e.x_end, y: e.y_end }
              : e.x_start != null && e.y_start != null
                ? { x: e.x_start, y: e.y_start }
                : null;
        if (!p) return null;

        const def = EVENT_DEF_MAP[e.event_type];
        const player = e.player_id ? roster.get(e.player_id) : undefined;
        const head = [
          `${e.minute}'`,
          def?.label ?? e.event_type,
          hasClip(e.video_start_ms) ? "▶" : "",
        ]
          .filter(Boolean)
          .join(" · ");
        const tail = [
          player?.full_name?.split(" ").slice(-1)[0] ?? "",
          e.outcome ? outcomeLabel(e.event_type, e.outcome) : "",
        ]
          .filter(Boolean)
          .join(" · ");

        const x = Math.min(Math.max(p.x * 1.5, 12), 138);
        const y = Math.min(Math.max(p.y, 8), 94);
        return (
          <g key={e.id}>
            <text
              x={x}
              y={y - 4.4}
              textAnchor="middle"
              fontSize={2.6}
              fontWeight={700}
              className="fill-foreground"
              paintOrder="stroke"
              stroke="var(--pitch-surface)"
              strokeWidth={0.8}
            >
              {head}
            </text>
            {tail && (
              <text
                x={x}
                y={y - 1.6}
                textAnchor="middle"
                fontSize={2.3}
                fontWeight={500}
                className="fill-foreground"
                opacity={0.78}
                paintOrder="stroke"
                stroke="var(--pitch-surface)"
                strokeWidth={0.7}
              >
                {tail}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
