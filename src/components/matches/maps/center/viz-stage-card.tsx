// Pitch card — the stage plus its professional chrome: zoom, reset,
// fullscreen, PNG download and the interactive legend. Layout only.
// The pitch is always shown in one piece (no cropped "frame" modes); a map
// may declare a wider framing such as the attacking half.

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Maximize2, Minimize2, RotateCcw, Video, ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MapStage } from "../map-engine/map-stage";
import { useMapViewport } from "../map-engine/map-viewport";
import { frameOf } from "../map-engine/pitch-frames";
import type { MapDefinition } from "../map-engine/map-types";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { VizLegend } from "./viz-legend";
import { downloadStagePng } from "./download-stage-png";


export function VizStageCard({
  map,
  events,
  roster,
  hoveredId,
  selectedIds,
  bookmarkedIds,
  onHover,
  onSelect,
  hiddenLegend,
  onToggleLegend,
  legendCounts,
  filename,
  totalEvents,
  videoEvents,
}: {
  map: MapDefinition;
  events: OverlayEvent[];
  roster: Map<string, RosterPlayer>;
  hoveredId: string | null;
  selectedIds: Set<string>;
  bookmarkedIds: Set<string>;
  onHover: (id: string | null) => void;
  onSelect: (id: string, opts?: { additive?: boolean }) => void;
  hiddenLegend: ReadonlySet<string>;
  onToggleLegend: (label: string) => void;
  legendCounts: Record<string, number>;
  filename: string;
  /** Events in the current match scope, for the "x of y" indicator. */
  totalEvents?: number;
  /** How many of the drawn events have a video moment available. */
  videoEvents?: number;
}) {
  const { zoomIn, zoomOut, reset, setBase } = useMapViewport();
  const cardRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [fullscreen, setFullscreen] = useState(false);

  // Each map declares how much of the pitch it frames; no manual cropping.
  useEffect(() => setBase(frameOf(map.frame).rect), [map.frame, setBase]);


  const toggleFullscreen = useCallback(async () => {
    const el = cardRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setFullscreen(false);
      } else {
        await el.requestFullscreen();
        setFullscreen(true);
      }
    } catch {
      toast.error("Fullscreen is not available in this browser");
    }
  }, []);

  const onDownload = useCallback(async () => {
    if (!svgRef.current) return;
    try {
      await downloadStagePng(svgRef.current, filename);
      toast.success("Pitch image downloaded");
    } catch {
      toast.error("Could not export the pitch image");
    }
  }, [filename]);

  return (
    <div
      ref={cardRef}
      className="flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm sm:p-5"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold leading-tight">{map.title}</h2>
          {map.description && (
            <p className="text-xs leading-relaxed text-muted-foreground">{map.description}</p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary" className="h-5 tabular-nums">
              {events.length}
              {totalEvents != null ? ` / ${totalEvents}` : ""} events
            </Badge>
            {videoEvents != null && videoEvents > 0 && (
              <Badge variant="outline" className="h-5 gap-1 tabular-nums">
                <Video className="h-3 w-3" /> {videoEvents} with video
              </Badge>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
          <IconAction label="Zoom out" onClick={zoomOut} icon={ZoomOut} />
          <IconAction label="Zoom in" onClick={zoomIn} icon={ZoomIn} />
          <IconAction label="Reset view" onClick={reset} icon={RotateCcw} />
          <IconAction label="Download PNG" onClick={onDownload} icon={Download} />
          <IconAction
            label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            onClick={toggleFullscreen}
            icon={fullscreen ? Minimize2 : Maximize2}
          />
        </div>
      </div>


      <div className="px-0 sm:px-2">
        {events.length === 0 ? (
          <div className="grid min-h-[240px] place-items-center rounded-xl border border-dashed bg-muted/20 p-8 text-center">
            <div>
              <p className="text-sm font-medium">No data available</p>
              <p className="mt-1 text-xs text-muted-foreground">
                No tagged events match this visualization with the current filters.
              </p>
            </div>
          </div>
        ) : events.every((e) => e.x_start == null || e.y_start == null) ? (
          // The events exist but were tagged without a pitch position, so there
          // is nothing to draw. Say so instead of showing an empty pitch.
          <div className="grid min-h-[240px] place-items-center rounded-xl border border-dashed bg-muted/20 p-8 text-center">
            <div>
              <p className="text-sm font-medium">No location tagged</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {events.length} matching event{events.length === 1 ? "" : "s"} were tagged without a
                pitch position, so nothing can be drawn. Add the start and end points from the
                tagging screen and this map fills in.
              </p>
            </div>
          </div>
        ) : (
        <MapStage
          ref={svgRef}
          map={map}
          events={events}
          roster={roster}
          hoveredId={hoveredId}
          selectedIds={selectedIds}
          bookmarkedIds={bookmarkedIds}
          onHover={onHover}
          onSelect={onSelect}
        />
        )}
      </div>


      {map.legend && map.legend.length > 0 && (
        <VizLegend
          items={map.legend}
          hidden={hiddenLegend}
          onToggle={onToggleLegend}
          counts={legendCounts}
        />
      )}
    </div>
  );
}

function IconAction({
  label,
  onClick,
  icon: Icon,
}: {
  label: string;
  onClick: () => void | Promise<void>;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size="icon"
          variant="outline"
          className="h-8 w-8"
          aria-label={label}
          onClick={() => void onClick()}
        >
          <Icon className="h-4 w-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
