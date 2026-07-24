import { useMemo } from "react";
import { EventGlyph } from "./event-glyph";
import { EventHoverCard } from "./event-hover-card";
import type { OverlayEvent, SelectionCtx } from "./event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";

// SVG overlay stacked above PitchCanvas. Consumes existing events verbatim;
// no calculations, no aggregation, no mutation. Pointer events are enabled
// only on the glyph shapes themselves so pitch clicks (placing coordinates)
// still pass through the empty regions.

export function PitchEventsOverlay({
  events,
  roster,
  hoveredId,
  selectedId,
  onHover,
  onSelect,
}: {
  events: OverlayEvent[];
  roster: RosterPlayer[];
} & SelectionCtx) {
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);

  // Only events with a location can be rendered — no calculations, we just
  // filter what has coordinates. Everything else lives in the timeline.
  const drawable = useMemo(
    () => events.filter((e) => e.x_start != null && e.y_start != null),
    [events],
  );

  const hoveredEvent = hoveredId ? events.find((e) => e.id === hoveredId) : null;
  const activeId = hoveredId ?? selectedId;

  return (
    <>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        {drawable.map((e) => {
          const isActive = activeId === e.id;
          const isSelected = selectedId === e.id;
          const isFaded = !!activeId && !isActive;
          return (
            <EventGlyph
              key={e.id}
              id={e.id}
              eventType={e.event_type}
              outcome={e.outcome}
              xStart={e.x_start as number}
              yStart={e.y_start as number}
              xEnd={e.x_end ?? null}
              yEnd={e.y_end ?? null}
              highlighted={isActive || isSelected}
              faded={isFaded}
              onHover={onHover}
              onSelect={onSelect}
            />
          );
        })}
      </svg>

      {hoveredEvent && hoveredEvent.x_start != null && hoveredEvent.y_start != null && (
        <EventHoverCard
          event={hoveredEvent}
          x={hoveredEvent.x_start as number}
          y={hoveredEvent.y_start as number}
          roster={rosterMap}
        />
      )}
    </>
  );
}
