// The dock rail in overlay mode: every widget as a small chip on the left or
// right edge. One click shows or hides it over the video.

import { Eye, EyeOff, PanelLeft, PanelRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { WIDGET_DEFS } from "./widget-registry";
import type { DockSide, FloatLayout } from "./float-types";

export function WidgetDock({
  layout,
  onToggle,
  onDockSide,
}: {
  layout: FloatLayout;
  onToggle: (id: string) => void;
  onDockSide: (side: DockSide) => void;
}) {
  const hiddenOf = new Map(layout.windows.map((w) => [w.id, w.hidden]));
  const SHORT: Record<string, string> = {
    "match-header": "Clock",
    "focus-bar": "Focus",
    video: "Video",
    pitch: "Pitch",
    "side-panel": "Details",
    "event-palette": "Tags",
    timeline: "Time",
  };
  return (
    <div
      className={cn(
        "absolute top-2 z-[9999] flex w-11 flex-col items-center gap-1 rounded-lg border bg-card/90 p-1 shadow-md backdrop-blur",
        layout.dock === "right" ? "right-2" : "left-2",
      )}
    >
      <button
        type="button"
        title={layout.dock === "right" ? "Move dock left" : "Move dock right"}
        className="rounded p-1 hover:bg-accent"
        onClick={() => onDockSide(layout.dock === "right" ? "left" : "right")}
      >
        {layout.dock === "right" ? (
          <PanelLeft className="h-4 w-4" />
        ) : (
          <PanelRight className="h-4 w-4" />
        )}
      </button>
      <div className="h-px w-full bg-border" />
      {WIDGET_DEFS.map((def) => {
        const hidden = hiddenOf.get(def.id) ?? false;
        return (
          <button
            key={def.id}
            type="button"
            title={`${hidden ? "Show" : "Hide"} ${def.title}`}
            onClick={() => onToggle(def.id)}
            className={cn(
              "flex w-full flex-col items-center gap-0.5 rounded px-1 py-1 text-[9px] leading-tight",
              hidden ? "text-muted-foreground hover:bg-accent" : "bg-primary/15 text-foreground",
            )}
          >
            {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span className="w-full truncate text-center">{SHORT[def.id] ?? def.title}</span>
          </button>
        );
      })}
    </div>
  );
}
