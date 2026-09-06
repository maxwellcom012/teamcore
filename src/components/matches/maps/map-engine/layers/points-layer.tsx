// Point layer — markers for one-coordinate events (or the start / end /
// touch anchor of two-coordinate events). Two marker styles form the shared
// visual language used across every map:
//   dot  — filled origin marker (where the action started)
//   ring — hollow destination marker (where the action arrived)

import { eventColor } from "@/components/matches/tagging/event-colors";
import { EVENT_DEF_MAP, type MatchOutcome } from "@/lib/matches/event-schema";
import { densityScale } from "../density";
import { touchPoint } from "../pitch-geometry";
import { useLayerContext } from "./layer-context";

export type PointStyle = "dot" | "ring";

export function PointsLayer({
  anchor = "start",
  radius = 1.05,
  style,
}: {
  anchor?: "start" | "end" | "touch";
  radius?: number;
  style?: PointStyle;
}) {
  const { events, hoveredId, selectedIds, bookmarkedIds, onHover, onSelect } = useLayerContext();
  const shape: PointStyle = style ?? (anchor === "end" ? "ring" : "dot");
  const d = densityScale(events.length);
  return (
    <g>
      {events.map((e) => {
        const touch = anchor === "touch" ? touchPoint(e) : null;
        const rawX = anchor === "touch" ? touch?.x : anchor === "start" ? e.x_start : e.x_end;
        const rawY = anchor === "touch" ? touch?.y : anchor === "start" ? e.y_start : e.y_end;

        if (rawX == null || rawY == null) return null;
        const x = rawX * 1.5;
        const y = rawY;
        const def = EVENT_DEF_MAP[e.event_type];
        const color = eventColor(e.event_type, def?.category ?? "other", e.outcome as MatchOutcome);
        const active = hoveredId === e.id || selectedIds.has(e.id);
        const faded = !!hoveredId && hoveredId !== e.id;
        const r = active ? radius * 1.55 : radius * d;
        return (
          <g key={e.id} opacity={faded ? 0.22 : 1}>
            {bookmarkedIds.has(e.id) && (
              <circle
                cx={x}
                cy={y}
                r={r * 2.1}
                fill="none"
                stroke="#eab308"
                strokeWidth={0.28}
                strokeDasharray="0.6 0.6"
              />
            )}
            {active && (
              <circle cx={x} cy={y} r={r * 2.4} fill={color} opacity={0.18} pointerEvents="none" />
            )}
            <circle
              cx={x}
              cy={y}
              r={r}
              fill={shape === "dot" ? color : "none"}
              stroke={shape === "dot" ? "var(--pitch-surface)" : color}
              strokeWidth={shape === "dot" ? 0.22 : 0.42}
              style={{ cursor: "pointer" }}
              onMouseEnter={() => onHover(e.id)}
              onMouseLeave={() => onHover(null)}
              onClick={(ev) => {
                ev.stopPropagation();
                onSelect(e.id, { additive: ev.ctrlKey || ev.metaKey });
              }}
            />
          </g>
        );
      })}
    </g>
  );
}

export const StartPointsLayer = () => <PointsLayer anchor="start" style="dot" />;
export const EndPointsLayer = () => <PointsLayer anchor="end" style="ring" />;
/** Draws the point a zone/box map actually tests: end point when present. */
export const TouchPointsLayer = () => <PointsLayer anchor="touch" style="dot" />;
