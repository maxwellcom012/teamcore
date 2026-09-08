import { useMemo } from "react";
import { EventGlyph } from "./event-glyph";
import { EventHoverCard } from "./event-hover-card";
import type { OverlayEvent, SelectionCtx } from "./event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";

// SVG overlay stacked above PitchCanvas. Consumes existing events verbatim;
// no calculations, no aggregation, no mutation. Pointer events are enabled
// only on the glyph shapes themselves so pitch clicks (placing coordinates)
// still pass through the empty regions.
//
// Phase 6C.2: also receives `bookmarkedIds` and `multiSelectedIds` for
// decoration. `onSelect` is called with `{additive}` so the workspace can
// distinguish plain click (edit) from Ctrl/Meta click (multi-select toggle).

export function PitchEventsOverlay({
  events,
  roster,
  hoveredId,
  selectedId,
  onHover,
  onSelect,
  bookmarkedIds,
  multiSelectedIds,
  flipX = false,
}: {
  events: OverlayEvent[];
  roster: RosterPlayer[];
  bookmarkedIds?: Set<string>;
  multiSelectedIds?: Set<string>;
  /** Display-only mirroring when the period is attacked to the left. */
  flipX?: boolean;
} & SelectionCtx) {
  const sx = (x: number) => (flipX ? 100 - x : x);
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  const drawable = useMemo(
    () => events.filter((e) => e.x_start != null && e.y_start != null),
    [events],
  );

  const hoveredEvent = hoveredId ? events.find((e) => e.id === hoveredId) : null;
  const activeId = hoveredId ?? selectedId;

  // Draw order only: highlighted events render last so they sit above a busy pitch.
  const ordered = useMemo(() => {
    const weight = (id: string) =>
      id === activeId ? 2 : (multiSelectedIds?.has(id) ?? false) || id === selectedId ? 1 : 0;
    return [...drawable].sort((a, b) => weight(a.id) - weight(b.id));
  }, [drawable, activeId, selectedId, multiSelectedIds]);

  return (
    <>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        {ordered.map((e) => {
          const isActive = activeId === e.id;
          const isMulti = multiSelectedIds?.has(e.id) ?? false;
          const isBookmarked = bookmarkedIds?.has(e.id) ?? false;
          const isSelected = selectedId === e.id || isMulti;
          const isFaded = !!activeId && !isActive;
          return (
            <g key={e.id}>
              {isBookmarked && (
                <circle
                  cx={sx(e.x_start as number)}
                  cy={e.y_start as number}
                  r={1.7}
                  fill="none"
                  stroke="#eab308"
                  strokeWidth={0.25}
                  strokeDasharray="0.5 0.5"
                />
              )}
              {isMulti && (
                <circle
                  cx={sx(e.x_start as number)}
                  cy={e.y_start as number}
                  r={2.1}
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth={0.25}
                />
              )}
              <EventGlyph
                id={e.id}
                eventType={e.event_type}
                outcome={e.outcome}
                xStart={sx(e.x_start as number)}
                yStart={e.y_start as number}
                xEnd={e.x_end != null ? sx(e.x_end) : null}
                yEnd={e.y_end ?? null}
                highlighted={isActive || isSelected}
                faded={isFaded}
                onHover={onHover}
                onSelect={onSelect}
              />
            </g>
          );
        })}
      </svg>

      {hoveredEvent && hoveredEvent.x_start != null && hoveredEvent.y_start != null && (
        <EventHoverCard
          event={hoveredEvent}
          x={sx(hoveredEvent.x_start as number)}
          y={hoveredEvent.y_start as number}
          roster={rosterMap}
        />
      )}
    </>
  );
}
