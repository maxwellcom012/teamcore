// Layout mode control: toggle editing, restore hidden widgets, reset default.

import { Eye, LayoutDashboard, RotateCcw } from "lucide-react";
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
import type { LayoutStoreApi } from "./use-layout-store";

export function LayoutToolbar({ store }: { store: LayoutStoreApi }) {
  const { editing, hiddenWidgets, actions } = store;
  const hideable = WIDGET_DEFS.filter((d) => d.canHide);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button
        size="sm"
        variant={editing ? "default" : "outline"}
        aria-pressed={editing}
        onClick={() => actions.setEditing(!editing)}
      >
        <LayoutDashboard className="mr-1 h-4 w-4" />
        {editing ? "Done" : "Layout"}
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline">
            <Eye className="mr-1 h-4 w-4" /> Widgets
            {hiddenWidgets.length > 0 && (
              <Badge variant="secondary" className="ml-1.5 h-5 px-1.5">
                {hiddenWidgets.length} hidden
              </Badge>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="text-xs">Show / hide widgets</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {hideable.map((def) => {
            const hidden = hiddenWidgets.includes(def.id);
            return (
              <DropdownMenuItem
                key={def.id}
                onSelect={(e) => {
                  e.preventDefault();
                  actions.toggleHidden(def.id);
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
          {LAYOUT_PRESETS.map((p) => (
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

      {editing && (
        <span className="text-[11px] text-muted-foreground">
          Drag a widget header to move, drag the bottom-right corner to resize.
        </span>
      )}
      {hiddenWidgets.length > 0 && !editing && (
        <span className="text-[11px] text-muted-foreground">
          {hiddenWidgets
            .map((id) => widgetDef(id)?.title ?? id)
            .join(", ")}{" "}
          hidden
        </span>
      )}
    </div>
  );
}
