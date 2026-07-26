// Shot-specific arrows: always draw a direction line from the shot origin
// toward its end coordinate, or — when the tagger didn't provide an end —
// toward the opponent goal (100, 50) in the "attacking to the right"
// pitch convention. Makes shot direction visible even without x_end/y_end.

import { EventGlyph } from "@/components/matches/tagging/event-glyph";
import { useLayerContext } from "./layer-context";

const GOAL_X = 100;
const GOAL_Y = 50;

export function ShotArrowsLayer() {
  const { events, hoveredId, selectedIds, onHover, onSelect } = useLayerContext();
  const activeId = hoveredId;
  return (
    <g>
      {events.map((e) => {
        if (e.x_start == null || e.y_start == null) return null;
        const hasEnd = e.x_end != null && e.y_end != null;
        const xEnd = hasEnd ? (e.x_end as number) : GOAL_X;
        const yEnd = hasEnd ? (e.y_end as number) : GOAL_Y;
        // Skip degenerate zero-length shots.
        if (xEnd === e.x_start && yEnd === e.y_start) return null;
        const isActive = activeId === e.id;
        const isSelected = selectedIds.has(e.id);
        const faded = !!activeId && !isActive;
        return (
          <EventGlyph
            key={e.id}
            id={e.id}
            eventType={e.event_type}
            outcome={e.outcome}
            xStart={e.x_start * 1.5}
            yStart={e.y_start}
            xEnd={xEnd * 1.5}
            yEnd={yEnd}
            highlighted={isActive || isSelected}
            faded={faded}
            onHover={onHover}
            onSelect={onSelect}
          />
        );
      })}
    </g>
  );
}
