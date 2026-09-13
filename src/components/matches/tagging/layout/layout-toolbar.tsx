// Layout mode control: switch between the docked grid and the floating overlay,
// toggle editing, restore hidden widgets, apply presets, reset default.

import { Eye, LayoutDashboard, Layers, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LAYOUT_PRESETS, WIDGET_DEFS, widgetDef } from "./widget-registry";
import { FLOAT_PRESETS } from "./float-registry";
import type { LayoutStoreApi } from "./use-layout-store";

export function LayoutToolbar({ store }: { store: LayoutStoreApi }) {
  const { editing, mode, hiddenWidgets, hiddenWindows, actions } = store;
  const hideable = WIDGET_DEFS.filter((d) => d.canHide);
  const overlay = mode === "float";
  const hiddenCount = overlay ? hiddenWindows.length : hiddenWidgets.length;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="flex overflow-hidden rounded-md border">
        <Button
          size="sm"
          variant={overlay ? "ghost" : "default"}
          className="rounded-none"
          onClick={() => actions.setMode("grid")}
        >
          <LayoutDashboard className="mr-1 h-4 w-4" /> Docked
        </Button>
        <Button
          size="sm"
          variant={overlay ? "default" : "ghost"}
          className="rounded-none"
          onClick={() => actions.setMode("float")}
        >
          <Layers className="mr-1 h-4 w-4" /> Overlay
        </Button>
      </div>

      {!overlay && (
        <Button
          size="sm"
          variant={editing ? "default" : "outline"}
          aria-pressed={editing}
          onClick={() => actions.setEditing(!editing)}
        >
          <LayoutDashboard className="mr-1 h-4 w-4" />
          {editing ? "Done" : "Layout"}
        </Button>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline">
            <Eye className="mr-1 h-4 w-4" /> Widgets
            {hiddenCount > 0 && (
              <Badge variant="secondary" className="ml-1.5 h-5 px-1.5">
                {hiddenCount} hidden
              </Badge>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="text-xs">Show / hide widgets</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {(overlay ? WIDGET_DEFS : hideable).map((def) => {
            const hidden = overlay
              ? hiddenWindows.includes(def.id)
              : hiddenWidgets.includes(def.id);
            return (
              <DropdownMenuItem
                key={def.id}
                onSelect={(e) => {
                  e.preventDefault();
                  if (overlay) actions.toggleWindowHidden(def.id);
                  else actions.toggleHidden(def.id);
                }}
                className="text-xs"
              >
                <span className="flex-1">{def.title}</span>
                <span className="text-muted-foreground">{hidden ? "Hidden" : "Visible"}</span>
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs">Presets</DropdownMenuLabel>
          {overlay
            ? FLOAT_PRESETS.map((p) => (
                <DropdownMenuItem
                  key={p.id}
                  className="text-xs"
                  onSelect={() => actions.applyFloatPreset(p.id)}
                >
                  <span className="flex-1">{p.label}</span>
                  <span className="text-muted-foreground">{p.hint}</span>
                </DropdownMenuItem>
              ))
            : LAYOUT_PRESETS.map((p) => (
                <DropdownMenuItem
                  key={p.id}
                  className="text-xs"
                  onSelect={() => actions.applyPreset(p.id)}
                >
                  <span className="flex-1">{p.label}</span>
                  <span className="text-muted-foreground">{p.hint}</span>
                </DropdownMenuItem>
              ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-xs" onSelect={() => actions.reset()}>
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset to default layout
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {overlay ? (
        <span className="text-[11px] text-muted-foreground">
          Drag a window title to move, corner to resize, droplet for transparency. Use the side rail
          to show or hide.
        </span>
      ) : editing ? (
        <span className="text-[11px] text-muted-foreground">
          Drag a widget header to move, drag the bottom-right corner to resize.
        </span>
      ) : (
        hiddenWidgets.length > 0 && (
          <span className="text-[11px] text-muted-foreground">
            {hiddenWidgets.map((id) => widgetDef(id)?.title ?? id).join(", ")} hidden
          </span>
        )
      )}
    </div>
  );
}
