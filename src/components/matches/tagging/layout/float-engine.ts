// Pure transformations for overlay ("floating window") mode: move, resize,
// opacity, stacking, collapse, hide, and recovery of malformed stored layouts.

import {
  clampOpacity,
  isFloatLayout,
  MIN_WINDOW_H,
  MIN_WINDOW_W,
  type FloatLayout,
  type FloatWindowBox,
} from "./float-types";
import { defaultFloatLayout, floatSeed } from "./float-registry";
import { WIDGET_DEFS, type WidgetId } from "./widget-registry";

export interface Surface {
  width: number;
  height: number;
}

/** Keep a window reachable: never fully outside the surface, never too small. */
export function clampWindow(win: FloatWindowBox, surface: Surface): FloatWindowBox {
  const maxW = Math.max(MIN_WINDOW_W, surface.width || win.w);
  const maxH = Math.max(MIN_WINDOW_H, surface.height || win.h);
  const w = Math.round(Math.min(maxW, Math.max(MIN_WINDOW_W, win.w)));
  const h = Math.round(Math.min(maxH, Math.max(MIN_WINDOW_H, win.h)));
  const x = Math.round(Math.min(Math.max(0, maxW - w), Math.max(0, win.x)));
  const y = Math.round(Math.min(Math.max(0, maxH - h), Math.max(0, win.y)));
  return { ...win, x, y, w, h, opacity: clampOpacity(win.opacity) };
}

function mapWindow(
  layout: FloatLayout,
  id: string,
  fn: (win: FloatWindowBox) => FloatWindowBox,
): FloatLayout {
  let changed = false;
  const windows = layout.windows.map((w) => {
    if (w.id !== id) return w;
    const next = fn(w);
    changed = true;
    return next;
  });
  return changed ? { ...layout, windows } : layout;
}

export function moveWindow(
  layout: FloatLayout,
  id: string,
  pos: { x: number; y: number },
  surface: Surface,
): FloatLayout {
  return mapWindow(layout, id, (w) => clampWindow({ ...w, x: pos.x, y: pos.y }, surface));
}

export function resizeWindow(
  layout: FloatLayout,
  id: string,
  size: { w: number; h: number },
  surface: Surface,
): FloatLayout {
  return mapWindow(layout, id, (win) => clampWindow({ ...win, w: size.w, h: size.h }, surface));
}

export function setWindowOpacity(layout: FloatLayout, id: string, opacity: number): FloatLayout {
  return mapWindow(layout, id, (w) => ({ ...w, opacity: clampOpacity(opacity) }));
}

export function setWindowCollapsed(
  layout: FloatLayout,
  id: string,
  collapsed: boolean,
): FloatLayout {
  return mapWindow(layout, id, (w) => ({ ...w, collapsed }));
}

export function setWindowHidden(layout: FloatLayout, id: string, hidden: boolean): FloatLayout {
  return mapWindow(layout, id, (w) => ({ ...w, hidden }));
}

export function bringToFront(layout: FloatLayout, id: string): FloatLayout {
  const top = layout.windows.reduce((max, w) => Math.max(max, w.z), 0);
  const target = layout.windows.find((w) => w.id === id);
  if (!target || target.z === top) return layout;
  return mapWindow(layout, id, (w) => ({ ...w, z: top + 1 }));
}

export function setDock(layout: FloatLayout, dock: FloatLayout["dock"]): FloatLayout {
  return layout.dock === dock ? layout : { ...layout, dock };
}

/** Drop unknown ids, add missing ones from the registry, clamp every value. */
export function mergeFloatWithRegistry(value: unknown, surface?: Surface): FloatLayout {
  const base = defaultFloatLayout();
  if (!isFloatLayout(value)) return base;
  const stored = new Map(value.windows.map((w) => [w.id, w]));
  const bounds: Surface = surface ?? { width: 0, height: 0 };
  return {
    version: base.version,
    dock: value.dock,
    windows: WIDGET_DEFS.map((def) => {
      const win = stored.get(def.id);
      if (!win) return { id: def.id, ...floatSeed(def.id as WidgetId) };
      return clampWindow({ ...win, id: def.id }, bounds);
    }),
  };
}
