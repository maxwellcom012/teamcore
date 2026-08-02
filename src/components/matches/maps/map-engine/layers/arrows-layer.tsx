// Renders arrows for events that have both start and end coordinates.
// Visual language (shared with the shot layer): a tapered shaft that grows
// from the origin toward the destination, a filled origin dot and a hollow
// destination ring — the marker vocabulary used by professional analysis
// platforms. Presentation only; no filtering or analytics happen here.

import { eventColor } from "@/components/matches/tagging/event-colors";
import { EVENT_DEF_MAP, type MatchOutcome } from "@/lib/matches/event-schema";
import { useLayerContext } from "./layer-context";

/** Tapered quad from (x1,y1) to (x2,y2): thin at the tail, wide at the head. */
export function taperedShaft(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  tail: number,
  head: number,
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  // Stop the shaft short so the arrowhead reads cleanly.
  const back = Math.min(len * 0.32, 2.6);
  const hx = x2 - (dx / len) * back;
  const hy = y2 - (dy / len) * back;
  return [
    `M ${x1 + nx * tail} ${y1 + ny * tail}`,
    `L ${hx + nx * head} ${hy + ny * head}`,
    `L ${hx - nx * head} ${hy - ny * head}`,
    `L ${x1 - nx * tail} ${y1 - ny * tail}`,
    "Z",
  ].join(" ");
}

function arrowHead(x1: number, y1: number, x2: number, y2: number, size: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const bx = x2 - ux * size * 1.7;
  const by = y2 - uy * size * 1.7;
  return `M ${x2} ${y2} L ${bx + nx * size} ${by + ny * size} L ${bx - nx * size} ${by - ny * size} Z`;
}

export function ArrowsLayer({ showEndRing = true }: { showEndRing?: boolean }) {
  const { events, hoveredId, selectedIds, onHover, onSelect } = useLayerContext();
  return (
    <g>
      {events.map((e) => {
        if (e.x_start == null || e.y_start == null || e.x_end == null || e.y_end == null)
          return null;
        const x1 = e.x_start * 1.5;
        const y1 = e.y_start;
        const x2 = e.x_end * 1.5;
        const y2 = e.y_end;
        const def = EVENT_DEF_MAP[e.event_type];
        const color = eventColor(e.event_type, def?.category ?? "other", e.outcome as MatchOutcome);
        const active = hoveredId === e.id || selectedIds.has(e.id);
        const faded = !!hoveredId && hoveredId !== e.id;
        const dashed = e.event_type === "long_ball" || e.outcome === "unsuccessful";
        const scale = active ? 1.5 : 1;
        return (
          <g
            key={e.id}
            opacity={faded ? 0.18 : active ? 1 : 0.9}
            style={{ cursor: "pointer" }}
            onMouseEnter={() => onHover(e.id)}
            onMouseLeave={() => onHover(null)}
            onClick={(ev) => {
              ev.stopPropagation();
              onSelect(e.id, { additive: ev.ctrlKey || ev.metaKey });
            }}
          >
            {/* Invisible fat hit-line keeps thin arrows easy to hover. */}
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={2.4} />
            {dashed ? (
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={color}
                strokeWidth={0.32 * scale}
                strokeDasharray="1.6 1.2"
                strokeLinecap="round"
              />
            ) : (
              <path d={taperedShaft(x1, y1, x2, y2, 0.12 * scale, 0.52 * scale)} fill={color} />
            )}
            <path d={arrowHead(x1, y1, x2, y2, 0.75 * scale)} fill={color} />
            <circle cx={x1} cy={y1} r={0.75 * scale} fill={color} />
            {showEndRing && (
              <circle
                cx={x2}
                cy={y2}
                r={0.9 * scale}
                fill="none"
                stroke={color}
                strokeWidth={0.28 * scale}
                opacity={0.9}
              />
            )}
          </g>
        );
      })}
    </g>
  );
}
