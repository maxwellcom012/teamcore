// Shot-specific arrows: a hairline direction line from the shot origin toward
// its end coordinate, or — when the tagger didn't provide an end — toward the
// opponent goal (100, 50) in the "attacking to the right" convention. Kept
// deliberately thin with a small arrowhead so a crowded box stays readable.

import { OUTCOME_COLOR, EVENT_COLOR_OVERRIDE } from "@/components/matches/tagging/event-colors";
import { SHOT_TONE } from "@/components/analysis/shot-glyph";
import { isGoalEvent, isShotOnTarget, isShotBlocked } from "@/lib/matches/outcome-classification";
import { useLayerContext } from "./layer-context";

const GOAL_X = 100;
const GOAL_Y = 50;

function shotColor(type: string, outcome: string): string {
  if (type === "goal") return SHOT_TONE.goal;
  if (type === "own_goal") return EVENT_COLOR_OVERRIDE.own_goal;
  const e = { event_type: type, outcome };
  if (isGoalEvent(e)) return SHOT_TONE.goal;
  if (type === "penalty" || isShotBlocked(e)) return SHOT_TONE.blocked;
  return isShotOnTarget(e) ? SHOT_TONE.on_target : SHOT_TONE.off_target;
}

function head(x1: number, y1: number, x2: number, y2: number, size = 1.1) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const p1x = x2 - size * Math.cos(angle - Math.PI / 8);
  const p1y = y2 - size * Math.sin(angle - Math.PI / 8);
  const p2x = x2 - size * Math.cos(angle + Math.PI / 8);
  const p2y = y2 - size * Math.sin(angle + Math.PI / 8);
  return `M ${p1x} ${p1y} L ${x2} ${y2} L ${p2x} ${p2y}`;
}

export function ShotArrowsLayer() {
  const { events, hoveredId, selectedIds, onHover, onSelect } = useLayerContext();
  return (
    <g>
      {events.map((e) => {
        if (e.x_start == null || e.y_start == null) return null;
        const hasEnd = e.x_end != null && e.y_end != null;
        const xEnd = (hasEnd ? (e.x_end as number) : GOAL_X) * 1.5;
        const yEnd = hasEnd ? (e.y_end as number) : GOAL_Y;
        const xStart = e.x_start * 1.5;
        const yStart = e.y_start;
        if (xEnd === xStart && yEnd === yStart) return null;

        const active = hoveredId === e.id || selectedIds.has(e.id);
        const faded = !!hoveredId && hoveredId !== e.id;
        const color = shotColor(e.event_type, e.outcome);
        const sw = active ? 0.32 : 0.2;
        const handlers = {
          onMouseEnter: () => onHover(e.id),
          onMouseLeave: () => onHover(null),
          onClick: (ev: React.MouseEvent) => {
            ev.stopPropagation();
            onSelect(e.id, { additive: ev.ctrlKey || ev.metaKey });
          },
          style: { cursor: "pointer" as const },
        };
        return (
          <g key={e.id} opacity={faded ? 0.18 : 1}>
            {/* invisible wide hit target for thin lines */}
            <line
              x1={xStart}
              y1={yStart}
              x2={xEnd}
              y2={yEnd}
              stroke="transparent"
              strokeWidth={2}
              {...handlers}
            />
            <line
              x1={xStart}
              y1={yStart}
              x2={xEnd}
              y2={yEnd}
              stroke={color}
              strokeWidth={sw}
              strokeLinecap="round"
              pointerEvents="none"
            />
            <path
              d={head(xStart, yStart, xEnd, yEnd, active ? 1.3 : 1)}
              stroke={color}
              strokeWidth={sw}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              pointerEvents="none"
            />
          </g>
        );
      })}
    </g>
  );
}
