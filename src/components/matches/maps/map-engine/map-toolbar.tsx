// Toolbar shown in the frame header. Zoom controls + a disabled Export
// button so future PNG/PDF work has a slot ready.

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Download, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { useMapViewport } from "./map-viewport";

export function MapToolbar() {
  const { zoomIn, zoomOut, reset } = useMapViewport();
  return (
    <div className="flex items-center gap-1">
      <Button size="icon" variant="outline" className="h-8 w-8" onClick={zoomOut} title="Zoom out">
        <ZoomOut className="h-4 w-4" />
      </Button>
      <Button size="icon" variant="outline" className="h-8 w-8" onClick={zoomIn} title="Zoom in">
        <ZoomIn className="h-4 w-4" />
      </Button>
      <Button size="icon" variant="outline" className="h-8 w-8" onClick={reset} title="Fit to pitch">
        <Maximize2 className="h-4 w-4" />
      </Button>
      <Tooltip>
        <TooltipTrigger asChild>
          <span>
            <Button size="icon" variant="outline" className="h-8 w-8" disabled>
              <Download className="h-4 w-4" />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>Export as PNG/PDF — coming soon</TooltipContent>
      </Tooltip>
    </div>
  );
}
