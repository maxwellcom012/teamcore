// Point layer — small markers for one-coordinate events (or the start /
// end anchors of two-coordinate events). Reused by shot maps, defensive
// action maps, recoveries/losses/set pieces.

import { eventColor } from "@/components/matches/tagging/event-colors";
import { EVENT_DEF_MAP, type MatchOutcome } from "@/lib/matches/event-schema";
import { touchPoint } from "../pitch-geometry";
import { useLayerContext } from "./layer-context";

export function PointsLayer({
  anchor = "start",
  radius = 1.1,
}: {
  anchor?: "start" | "end" | "touch";
  radius?: number;
}) {
  const { events, hoveredId, selectedIds, bookmarkedIds, onHover, onSelect } = useLayerContext();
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
        return (
          <g key={e.id} opacity={faded ? 0.25 : 1}>
            {bookmarkedIds.has(e.id) && (
              <circle
                cx={x}
                cy={y}
                r={radius * 2}
                fill="none"
                stroke="#eab308"
                strokeWidth={0.35}
                strokeDasharray="0.6 0.6"
              />
            )}
            <circle
              cx={x}
              cy={y}
              r={active ? radius * 1.5 : radius}
              fill={color}
              stroke="white"
              strokeWidth={0.25}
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

export const StartPointsLayer = () => <PointsLayer anchor="start" />;
export const EndPointsLayer = () => <PointsLayer anchor="end" />;
/** Draws the point a zone/box map actually tests: end point when present. */
export const TouchPointsLayer = () => <PointsLayer anchor="touch" />;
