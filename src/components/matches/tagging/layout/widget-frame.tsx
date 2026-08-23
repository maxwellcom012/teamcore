// Wrapper around every workspace widget. In Layout mode it grows a header with
// a drag handle, reorder buttons, a hide button and a resize corner. Outside
// Layout mode it is a plain bordered surface, visually identical to before.

import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { ChevronDown, ChevronUp, EyeOff, GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WidgetDef } from "./widget-registry";

export function WidgetFrame({
  def,
  editing,
  children,
  className,
  onDragStart,
  onResizeStart,
  onHide,
  onReorder,
}: {
  def: WidgetDef;
  editing: boolean;
  children: ReactNode;
  className?: string;
  onDragStart?: (e: ReactPointerEvent<HTMLElement>) => void;
  onResizeStart?: (e: ReactPointerEvent<HTMLElement>) => void;
  onHide?: () => void;
  onReorder?: (delta: -1 | 1) => void;
}) {
  return (
    <section
      aria-label={def.title}
      className={cn(
        "relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-md border bg-card",
        editing && "ring-1 ring-primary/40",
        className,
      )}
    >
      {editing && (
        <header
          className="flex shrink-0 cursor-grab touch-none items-center gap-1 border-b bg-muted/60 px-2 py-1 active:cursor-grabbing"
          onPointerDown={onDragStart}
        >
          <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="truncate text-[11px] font-medium">{def.title}</span>
          <span className="ml-auto flex items-center gap-0.5">
            <button
              type="button"
              className="rounded p-0.5 hover:bg-accent"
              title="Move earlier"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onReorder?.(-1)}
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="rounded p-0.5 hover:bg-accent"
              title="Move later"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onReorder?.(1)}
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {def.canHide && (
              <button
                type="button"
                className="rounded p-0.5 hover:bg-accent"
                title="Hide widget"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onHide}
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>
            )}
          </span>
        </header>
      )}

      <div className={cn("flex min-h-0 flex-1 flex-col overflow-auto", editing && "opacity-90")}>
        {children}
      </div>

      {editing && (
        <button
          type="button"
          aria-label={`Resize ${def.title}`}
          onPointerDown={onResizeStart}
          className="absolute bottom-0 right-0 h-4 w-4 cursor-se-resize touch-none rounded-tl border-l border-t bg-primary/70"
        />
      )}
    </section>
  );
}
