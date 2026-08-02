// Pitch card — the stage plus its professional chrome: pitch framing
// (full / attacking half / penalty area), zoom, reset, fullscreen, PNG
// download and the interactive legend. Layout only.

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { MapStage } from "../map-engine/map-stage";
import { useMapViewport } from "../map-engine/map-viewport";
import { FRAME_ORDER, PITCH_FRAMES, type PitchFrameKey } from "../map-engine/pitch-frames";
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
}) {
  const { zoomIn, zoomOut, reset, setBase } = useMapViewport();
  const cardRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [frame, setFrame] = useState<PitchFrameKey>(map.frame ?? "full");

  // A new map resets the framing to its declared preference.
  useEffect(() => setFrame(map.frame ?? "full"), [map.id, map.frame]);
  useEffect(() => setBase(PITCH_FRAMES[frame].rect), [frame, setBase]);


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
            <p className="truncate text-xs text-muted-foreground">{map.description}</p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
          <div className="mr-1 flex items-center rounded-lg border bg-muted/40 p-0.5">
            {FRAME_ORDER.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFrame(k)}
                aria-pressed={frame === k}
                className={cn(
                  "h-7 rounded-md px-2 text-[11px] font-medium transition-colors",
                  frame === k
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {PITCH_FRAMES[k].label}
              </button>
            ))}
          </div>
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
