// Composes the pitch, active-map layers, viewport, toolbar and legend.
// Owns the SVG element (`svgRef`) so a future export step can serialize
// it to PNG/PDF.

import { forwardRef, useMemo, useRef } from "react";
import type { MapDefinition, MapRenderProps } from "./map-types";
import { MapPitch } from "./map-pitch";
import { MapLegend } from "./map-legend";
import { MapToolbar } from "./map-toolbar";
import { MapViewportProvider, useMapViewport, useViewportPointerHandlers } from "./map-viewport";
import { LayerContext, type LayerContextValue, HoverLayer } from "./layers";

export interface MapFrameProps extends MapRenderProps {
  map: MapDefinition;
}

export const MapFrame = forwardRef<SVGSVGElement, MapFrameProps>(function MapFrame(props, ref) {
  return (
    <MapViewportProvider>
      <MapFrameInner {...props} svgRef={ref} />
    </MapViewportProvider>
  );
});

function MapFrameInner(props: MapFrameProps & { svgRef: React.Ref<SVGSVGElement> }) {
  const { map, events, roster, hoveredId, selectedIds, bookmarkedIds, onHover, onSelect, svgRef } =
    props;
  const { view } = useMapViewport();
  const { wrapRef, onWheel, onPointerDown, onPointerMove, onPointerUp, onPointerCancel } =
    useViewportPointerHandlers();
  const layerCtxRef = useRef<LayerContextValue>({
    events,
    roster,
    hoveredId,
    selectedIds,
    bookmarkedIds,
    onHover,
    onSelect,
  });
  layerCtxRef.current = {
    events,
    roster,
    hoveredId,
    selectedIds,
    bookmarkedIds,
    onHover,
    onSelect,
  };

  const layerValue = useMemo<LayerContextValue>(
    () => ({ events, roster, hoveredId, selectedIds, bookmarkedIds, onHover, onSelect }),
    [events, roster, hoveredId, selectedIds, bookmarkedIds, onHover, onSelect],
  );

  const Plugin = map.render;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold leading-tight">{map.title}</h2>
          {map.description && <p className="text-xs text-muted-foreground">{map.description}</p>}
        </div>
        <MapToolbar />
      </div>

      <div
        ref={wrapRef}
        className="relative aspect-[3/2] w-full overflow-hidden rounded-md border bg-gradient-to-r from-emerald-800 via-emerald-700 to-emerald-800 touch-none select-none"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        style={{ cursor: "grab" }}
      >
        <svg
          ref={svgRef}
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          preserveAspectRatio="xMidYMid meet"
          className="absolute inset-0 h-full w-full"
        >
          {/* Base pitch is always drawn — plugins compose their own layers above. */}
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

        {/* Hover card sits outside the SVG viewport transform so it isn't
            distorted by zoom/pan — its own placement is percentage-based. */}
        <LayerContext.Provider value={layerValue}>
          <HoverLayer />
        </LayerContext.Provider>
      </div>

      {map.legend && <MapLegend items={map.legend} />}
    </div>
  );
}
