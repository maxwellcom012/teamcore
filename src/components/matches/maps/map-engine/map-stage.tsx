// Pitch stage — owns the SVG element only. Header, toolbar and legend live
// in the Visualization Center layout, so this component stays a pure canvas
// that can be embedded in any card. Must be rendered inside
// <MapViewportProvider>.

import { forwardRef, useMemo } from "react";
import type { MapDefinition, MapRenderProps } from "./map-types";
import { MapPitch } from "./map-pitch";
import { useMapViewport, useViewportPointerHandlers } from "./map-viewport";
import { LayerContext, type LayerContextValue, HoverLayer } from "./layers";

export interface MapStageProps extends MapRenderProps {
  map: MapDefinition;
}

export const MapStage = forwardRef<SVGSVGElement, MapStageProps>(function MapStage(props, ref) {
  const { map, events, roster, hoveredId, selectedIds, bookmarkedIds, onHover, onSelect } = props;
  const { view } = useMapViewport();
  const { wrapRef, onWheel, onPointerDown, onPointerMove, onPointerUp, onPointerCancel } =
    useViewportPointerHandlers();

  const layerValue = useMemo<LayerContextValue>(
    () => ({ events, roster, hoveredId, selectedIds, bookmarkedIds, onHover, onSelect }),
    [events, roster, hoveredId, selectedIds, bookmarkedIds, onHover, onSelect],
  );

  const Plugin = map.render;

  return (
    <div
      ref={wrapRef}
      className="relative aspect-[3/2] w-full select-none touch-none overflow-hidden rounded-xl ring-1 ring-inset ring-white/10"
      style={{
        background:
          "linear-gradient(100deg, hsl(155 45% 16%) 0%, hsl(155 42% 21%) 48%, hsl(155 45% 16%) 100%)",
        cursor: "grab",
      }}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      {/* Mown-grass banding — purely decorative. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          background:
            "repeating-linear-gradient(90deg, #ffffff 0 8.33%, transparent 8.33% 16.66%)",
        }}
      />
      <svg
        ref={ref}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 h-full w-full"
      >
        <MapPitch />
        <LayerContext.Provider value={layerValue}>
          <Plugin
            events={events}
            roster={roster}
            hoveredId={hoveredId}
            selectedIds={selectedIds}
            bookmarkedIds={bookmarkedIds}
            onHover={onHover}
            onSelect={onSelect}
          />
        </LayerContext.Provider>
      </svg>

      {/* Hover card sits outside the SVG viewport transform so zoom/pan
          never distorts it. */}
      <LayerContext.Provider value={layerValue}>
        <HoverLayer />
      </LayerContext.Provider>
    </div>
  );
});
