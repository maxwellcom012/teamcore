// Overlay mode surface: the video fills the whole area and every other widget
// floats above it as a movable, resizable, semi-transparent window.

import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { WIDGET_DEF_MAP, WIDGET_DEFS, type WidgetId } from "./widget-registry";
import { FloatWindow } from "./float-window";
import { WidgetDock } from "./widget-dock";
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

export function FloatCanvas({
  store,
  slots,
  minHeight = 720,
}: {
  store: LayoutStoreApi;
  slots: Partial<Record<WidgetId, ReactNode>>;
  minHeight?: number;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<DragState | null>(null);
  const [, force] = useState(0);
  const float = store.float;

  const surface = useCallback(() => {
    const el = hostRef.current;
    return { width: el?.clientWidth ?? 0, height: el?.clientHeight ?? 0 };
  }, []);

  const onPointerMove = useCallback(
    (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (d.mode === "move") {
        store.actions.moveWindow(d.id, { x: d.originX + dx, y: d.originY + dy }, surface());
      } else {
        store.actions.resizeWindow(d.id, { w: d.originW + dx, h: d.originH + dy }, surface());
      }
    },
    [store.actions, surface],
  );

  const endDrag = useCallback(() => {
    drag.current = null;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", endDrag);
  }, [onPointerMove]);

  const beginDrag = useCallback(
    (id: string, mode: "move" | "resize") => (e: ReactPointerEvent<HTMLElement>) => {
      const win = float.windows.find((w) => w.id === id);
      if (!win) return;
      e.preventDefault();
      store.actions.bringToFront(id);
      drag.current = {
        id,
        mode,
        startX: e.clientX,
        startY: e.clientY,
        originX: win.x,
        originY: win.y,
        originW: win.w,
        originH: win.h,
      };
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", endDrag);
    },
    [float.windows, store.actions, onPointerMove, endDrag],
  );

  useEffect(() => endDrag, [endDrag]);

  // Re-clamp once the surface is measured so a stored layout from a wider
  // screen never leaves a window off-screen.
  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => force((n) => n + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const videoWin = float.windows.find((w) => w.id === "video");
  const videoHidden = videoWin?.hidden ?? false;

  return (
    <div
      ref={hostRef}
      className="relative w-full overflow-hidden rounded-lg border bg-black/95"
      style={{ height: `max(${minHeight}px, calc(100vh - 9rem))` }}
    >
      {/* Video is the background layer, never a window. */}
      {!videoHidden && (
        <div className="absolute inset-0" style={{ opacity: videoWin?.opacity ?? 1 }}>
          {slots["video"]}
        </div>
      )}

      {WIDGET_DEFS.filter((d) => d.id !== "video").map((def) => {
        const win = float.windows.find((w) => w.id === def.id);
        const content = slots[def.id];
        if (!win || win.hidden || !content) return null;
        return (
          <FloatWindow
            key={def.id}
            title={def.title}
            win={win}
            canHide={WIDGET_DEF_MAP[def.id]?.canHide ?? true}
            onDragStart={beginDrag(def.id, "move")}
            onResizeStart={beginDrag(def.id, "resize")}
            onFocus={() => store.actions.bringToFront(def.id)}
            onOpacity={(v) => store.actions.setWindowOpacity(def.id, v)}
            onCollapse={(c) => store.actions.setWindowCollapsed(def.id, c)}
            onHide={() => store.actions.setWindowHidden(def.id, true)}
          >
            {content}
          </FloatWindow>
        );
      })}

      <WidgetDock
        layout={float}
        onToggle={(id) => store.actions.toggleWindowHidden(id)}
        onDockSide={(side) => store.actions.setDock(side)}
      />
    </div>
  );
}
