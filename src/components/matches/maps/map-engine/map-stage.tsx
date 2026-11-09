// Pitch stage — owns the SVG element only. Header, toolbar and legend live
// in the Visualization Center layout, so this component stays a pure canvas
// that can be embedded in any card. Must be rendered inside
// <MapViewportProvider>.

import { forwardRef, useId, useMemo } from "react";
import type { MapDefinition, MapRenderProps } from "./map-types";
import { MapPitch } from "./map-pitch";
import { useMapViewport, useViewportPointerHandlers } from "./map-viewport";
import { isPortraitRect } from "./pitch-frames";
import { LayerContext, type LayerContextValue, HoverLayer } from "./layers";

export interface MapStageProps extends MapRenderProps {
  map: MapDefinition;
}

export const MapStage = forwardRef<SVGSVGElement, MapStageProps>(function MapStage(props, ref) {
  const { map, events, roster, hoveredId, selectedIds, bookmarkedIds, onHover, onSelect } = props;
  const { view, base } = useMapViewport();
  const gid = useId().replace(/:/g, "");
  const { wrapRef, onWheel, onPointerDown, onPointerMove, onPointerUp, onPointerCancel } =
    useViewportPointerHandlers();

  const layerValue = useMemo<LayerContextValue>(
    () => ({ events, roster, hoveredId, selectedIds, bookmarkedIds, onHover, onSelect }),
    [events, roster, hoveredId, selectedIds, bookmarkedIds, onHover, onSelect],
  );

  const Plugin = map.render;

  // Cropped framings (attacking half / penalty area) are drawn upright so the
  // card stays compact — a pure rotation of the same user space, no mirroring.
  const portrait = isPortraitRect(base);
  const viewBox = portrait
    ? `0 0 ${view.h} ${view.w}`
    : `${view.x} ${view.y} ${view.w} ${view.h}`;
  const rotate = `matrix(0 -1 1 0 ${-view.y} ${view.x + view.w})`;

  return (
    <div
      ref={wrapRef}
      className="relative mx-auto w-full select-none touch-none overflow-hidden rounded-xl ring-1 ring-inset ring-white/10"
      style={{
        aspectRatio: portrait ? `${base.h} / ${base.w}` : `${base.w} / ${base.h}`,
        maxWidth: portrait ? "min(100%, 22rem)" : "min(100%, 42rem)",
        maxHeight: portrait ? "24rem" : "26rem",
        background:
          "radial-gradient(120% 100% at 50% 0%, var(--pitch-surface-2) 0%, var(--pitch-surface) 62%, var(--pitch-surface) 100%)",
        cursor: "grab",
      }}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      {/* Faint technical grid + vignette — keeps the canvas app-native. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(to right, var(--pitch-line-soft) 1px, transparent 1px), linear-gradient(to bottom, var(--pitch-line-soft) 1px, transparent 1px)",
  backgroundSize: portrait ? "12.5% 8.33%" : "8.33% 12.5%",
          maskImage: "radial-gradient(120% 90% at 50% 50%, black 45%, transparent 100%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ boxShadow: "inset 0 0 90px 20px oklch(0 0 0 / 0.55)" }}
      />
      <svg
        ref={ref}
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          {/* Soft glow reused by highlighted markers and arrows. */}
          <filter id={`glow-${gid}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="0.6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g transform={portrait ? rotate : undefined}>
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
        </g>
      </svg>

      {/* Hover card sits outside the SVG viewport transform so zoom/pan
          never distorts it. */}
      <LayerContext.Provider value={layerValue}>
        <HoverLayer />
      </LayerContext.Provider>
    </div>
  );
});
