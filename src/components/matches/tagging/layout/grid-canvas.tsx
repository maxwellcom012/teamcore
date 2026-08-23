// The 12-column grid renderer. Widgets are absolutely positioned from grid
// units, so the layout is fully responsive: column width is derived from the
// measured container width, never from hardcoded pixels. Below `stackBelow`
// px the canvas falls back to a single stacked column.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { GRID_GAP, GRID_ROW_HEIGHT, type WorkspaceLayout } from "./layout-types";
import { layoutRows, stackedLayout } from "./layout-engine";
import { WIDGET_DEFS, type WidgetId } from "./widget-registry";
import { WidgetFrame } from "./widget-frame";
import type { LayoutStoreApi } from "./use-layout-store";

interface DragState {
  id: string;
  mode: "move" | "resize";
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  originW: number;
  originH: number;
}

export function GridCanvas({
  store,
  slots,
  stackBelow = 1024,
}: {
  store: LayoutStoreApi;
  slots: Partial<Record<WidgetId, ReactNode>>;
  stackBelow?: number;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const drag = useRef<DragState | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const stacked = width > 0 && width < stackBelow;
  const effective: WorkspaceLayout = useMemo(
    () => (stacked ? stackedLayout(store.layout) : store.layout),
    [stacked, store.layout],
  );

  const colWidth = useMemo(() => {
    const cols = effective.columns;
    if (!width || cols < 1) return 0;
    return (width - GRID_GAP * (cols - 1)) / cols;
  }, [width, effective.columns]);

  const rows = layoutRows(effective);
  const canEdit = store.editing && !stacked;

  const onPointerMove = useCallback(
    (e: PointerEvent) => {
      const d = drag.current;
      if (!d || !colWidth) return;
      const dx = Math.round((e.clientX - d.startX) / (colWidth + GRID_GAP));
      const dy = Math.round((e.clientY - d.startY) / (GRID_ROW_HEIGHT + GRID_GAP));
      if (d.mode === "move") {
        store.actions.move(d.id, { x: d.originX + dx, y: d.originY + dy });
      } else {
        store.actions.resize(d.id, { w: d.originW + dx, h: d.originH + dy });
      }
    },
    [colWidth, store.actions],
  );

  const endDrag = useCallback(() => {
    drag.current = null;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", endDrag);
  }, [onPointerMove]);

  const beginDrag = useCallback(
    (id: string, mode: "move" | "resize") => (e: ReactPointerEvent<HTMLElement>) => {
      if (!canEdit) return;
      const box = effective.widgets.find((w) => w.id === id);
      if (!box) return;
      e.preventDefault();
      drag.current = {
        id,
        mode,
        startX: e.clientX,
        startY: e.clientY,
        originX: box.x,
        originY: box.y,
        originW: box.w,
        originH: box.h,
      };
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", endDrag);
    },
    [canEdit, effective.widgets, onPointerMove, endDrag],
  );

  useEffect(() => endDrag, [endDrag]);

  return (
    <div
      ref={hostRef}
      className="relative w-full"
      style={{ height: rows * GRID_ROW_HEIGHT + (rows - 1) * GRID_GAP }}
    >
      {WIDGET_DEFS.map((def) => {
        const box = effective.widgets.find((w) => w.id === def.id);
        const content = slots[def.id];
        if (!box || box.hidden || !content) return null;
        return (
          <div
            key={def.id}
            className="absolute"
            style={{
              left: box.x * (colWidth + GRID_GAP),
              top: box.y * (GRID_ROW_HEIGHT + GRID_GAP),
              width: box.w * colWidth + (box.w - 1) * GRID_GAP,
              height: box.h * GRID_ROW_HEIGHT + (box.h - 1) * GRID_GAP,
            }}
          >
            <WidgetFrame
              def={def}
              editing={canEdit}
              className="h-full"
              onDragStart={beginDrag(def.id, "move")}
              onResizeStart={beginDrag(def.id, "resize")}
              onHide={() => store.actions.hide(def.id)}
              onReorder={(delta) => store.actions.reorder(def.id, delta)}
            >
              {content}
            </WidgetFrame>
          </div>
        );
      })}
    </div>
  );
}
