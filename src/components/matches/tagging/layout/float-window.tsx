// One floating window: draggable title bar, opacity slider, collapse, hide and
// a resize corner. Semi-transparent windows become fully opaque on hover so
// numbers stay readable while typing.

import { useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { ChevronDown, ChevronUp, EyeOff, GripVertical, Droplet } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { COLLAPSED_HEIGHT, MAX_OPACITY, MIN_OPACITY, type FloatWindowBox } from "./float-types";

export function FloatWindow({
  title,
  win,
  children,
  onDragStart,
  onResizeStart,
  onFocus,
  onOpacity,
  onCollapse,
  onHide,
  canHide,
}: {
  title: string;
  win: FloatWindowBox;
  children: ReactNode;
  onDragStart: (e: ReactPointerEvent<HTMLElement>) => void;
  onResizeStart: (e: ReactPointerEvent<HTMLElement>) => void;
  onFocus: () => void;
  onOpacity: (value: number) => void;
  onCollapse: (collapsed: boolean) => void;
  onHide: () => void;
  canHide: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const opacity = hovered ? Math.max(win.opacity, 0.97) : win.opacity;

  return (
    <section
      aria-label={title}
      onPointerDown={onFocus}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      className="absolute flex flex-col overflow-hidden rounded-lg border bg-card shadow-lg"
      style={{
        left: win.x,
        top: win.y,
        width: win.w,
        height: win.collapsed ? COLLAPSED_HEIGHT : win.h,
        zIndex: win.z,
        opacity,
      }}
    >
      <header
        className="flex h-[34px] shrink-0 cursor-grab touch-none items-center gap-1 border-b bg-muted/80 px-2 active:cursor-grabbing"
        onPointerDown={onDragStart}
      >
        <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="truncate text-[11px] font-medium">{title}</span>
        <span className="ml-auto flex items-center gap-0.5">
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                title="Transparency"
                className="rounded p-0.5 hover:bg-accent"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <Droplet className="h-3.5 w-3.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              className="w-48"
              align="end"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span>Opacity</span>
                <span className="text-muted-foreground">{Math.round(win.opacity * 100)}%</span>
              </div>
              <Slider
                value={[win.opacity * 100]}
                min={MIN_OPACITY * 100}
                max={MAX_OPACITY * 100}
                step={5}
                onValueChange={(v) => onOpacity((v[0] ?? 100) / 100)}
              />
            </PopoverContent>
          </Popover>
          <button
            type="button"
            title={win.collapsed ? "Expand" : "Collapse"}
            className="rounded p-0.5 hover:bg-accent"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onCollapse(!win.collapsed)}
          >
            {win.collapsed ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </button>
          {canHide && (
            <button
              type="button"
              title="Send to dock"
              className="rounded p-0.5 hover:bg-accent"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onHide}
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          )}
        </span>
      </header>

      <div className={cn("min-h-0 flex-1 overflow-auto", win.collapsed && "hidden")}>{children}</div>

      {!win.collapsed && (
        <button
          type="button"
          aria-label={`Resize ${title}`}
          onPointerDown={onResizeStart}
          className="absolute bottom-0 right-0 h-4 w-4 cursor-se-resize touch-none rounded-tl border-l border-t bg-primary/70"
        />
      )}
    </section>
  );
}
