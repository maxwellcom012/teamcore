// Renders arrows for events that have both start and end coordinates.
// Each arrow is an <EventGlyph> so the visual language matches the tagging
// canvas exactly (color, curvature, dashing all derived per event type).

import { EventGlyph } from "@/components/matches/tagging/event-glyph";
import { useLayerContext } from "./layer-context";

export function ArrowsLayer() {
  const { events, hoveredId, selectedIds, onHover, onSelect } = useLayerContext();
  const activeId = hoveredId;
  return (
    <g>
      {events.map((e) => {
        if (e.x_start == null || e.y_start == null || e.x_end == null || e.y_end == null)
          return null;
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
            xEnd={e.x_end * 1.5}
            yEnd={e.y_end}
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
