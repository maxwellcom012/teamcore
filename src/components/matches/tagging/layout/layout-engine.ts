// Pure grid math: collision resolution, vertical compaction, move/resize,
// hide/show and registry merging. Kept free of React so it is unit-testable.

import {
  GRID_COLUMNS,
  LAYOUT_VERSION,
  MAX_GRID_ROWS,
  clampBox,
  isWorkspaceLayout,
  type WidgetBox,
  type WorkspaceLayout,
} from "./layout-types";
import { WIDGET_DEFS, defaultLayout, widgetDef } from "./widget-registry";

function overlaps(a: WidgetBox, b: WidgetBox): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

const visible = (w: WidgetBox) => !w.hidden;

/**
 * Push every widget that collides with `movedId` downwards, cascading. Mirrors
 * the familiar "vertical push" behaviour of dashboard grids.
 */
export function resolveCollisions(widgets: WidgetBox[], movedId: string): WidgetBox[] {
  const out = widgets.map((w) => ({ ...w }));
  const queue: string[] = [movedId];
  let guard = 0;

  while (queue.length && guard < 500) {
    guard += 1;
    const currentId = queue.shift()!;
    const current = out.find((w) => w.id === currentId);
    if (!current || current.hidden) continue;

    for (const other of out) {
      if (other.id === current.id || other.hidden) continue;
      if (!overlaps(current, other)) continue;
      other.y = current.y + current.h;
      if (other.y + other.h > MAX_GRID_ROWS) other.y = Math.max(0, MAX_GRID_ROWS - other.h);
      queue.push(other.id);
    }
  }
  return out;
}

/** Remove vertical gaps so widgets float up to the first free row. */
export function compactVertical(widgets: WidgetBox[]): WidgetBox[] {
  const sorted = widgets.map((w) => ({ ...w })).sort((a, b) => a.y - b.y || a.x - b.x);
  const placed: WidgetBox[] = [];
  for (const w of sorted) {
    if (w.hidden) {
      placed.push(w);
      continue;
    }
    let y = w.y;
    while (y > 0) {
      const probe = { ...w, y: y - 1 };
      if (placed.filter(visible).some((p) => overlaps(probe, p))) break;
      y -= 1;
    }
    placed.push({ ...w, y });
  }
  return placed;
}

function withWidget(layout: WorkspaceLayout, next: WidgetBox): WorkspaceLayout {
  const widgets = layout.widgets.map((w) => (w.id === next.id ? next : w));
  return {
    ...layout,
    widgets: compactVertical(resolveCollisions(widgets, next.id)),
  };
}

export function moveWidget(
  layout: WorkspaceLayout,
  id: string,
  pos: { x: number; y: number },
): WorkspaceLayout {
  const current = layout.widgets.find((w) => w.id === id);
  const def = widgetDef(id);
  if (!current || !def) return layout;
  const next = clampBox({ ...current, x: pos.x, y: pos.y }, def.minW, def.minH);
  return withWidget(layout, next);
}

export function resizeWidget(
  layout: WorkspaceLayout,
  id: string,
  size: { w: number; h: number },
): WorkspaceLayout {
  const current = layout.widgets.find((w) => w.id === id);
  const def = widgetDef(id);
  if (!current || !def) return layout;
  const next = clampBox({ ...current, w: size.w, h: size.h }, def.minW, def.minH);
  return withWidget(layout, next);
}

export function setWidgetHidden(
  layout: WorkspaceLayout,
  id: string,
  hidden: boolean,
): WorkspaceLayout {
  const def = widgetDef(id);
  if (!def) return layout;
  if (hidden && !def.canHide) return layout;
  const widgets = layout.widgets.map((w) => (w.id === id ? { ...w, hidden } : w));
  return { ...layout, widgets: compactVertical(hidden ? widgets : resolveCollisions(widgets, id)) };
}

/** Move a widget one slot earlier/later in reading order (row, then column). */
export function reorderWidget(layout: WorkspaceLayout, id: string, delta: -1 | 1): WorkspaceLayout {
  const order = layout.widgets
    .filter(visible)
    .slice()
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const index = order.findIndex((w) => w.id === id);
  const target = order[index + delta];
  const current = order[index];
  if (index < 0 || !target || !current) return layout;
  const widgets = layout.widgets.map((w) => {
    if (w.id === current.id) return { ...w, x: target.x, y: target.y };
    if (w.id === target.id) return { ...w, x: current.x, y: current.y };
    return w;
  });
  return { ...layout, widgets: compactVertical(resolveCollisions(widgets, id)) };
}

/**
 * Reconcile a stored layout with the current registry: drop unknown widgets,
 * add newly registered ones at their default position, clamp every box.
 */
export function mergeWithRegistry(stored: unknown): WorkspaceLayout {
  if (!isWorkspaceLayout(stored)) return defaultLayout();
  const byId = new Map(stored.widgets.map((w) => [w.id, w]));
  const widgets: WidgetBox[] = WIDGET_DEFS.map((def) => {
    const existing = byId.get(def.id);
    const box: WidgetBox = existing
      ? { id: def.id, x: existing.x, y: existing.y, w: existing.w, h: existing.h, hidden: existing.hidden }
      : { id: def.id, ...def.defaultBox, hidden: false };
    const clamped = clampBox(box, def.minW, def.minH);
    return def.canHide ? clamped : { ...clamped, hidden: false };
  });
  return {
    version: LAYOUT_VERSION,
    columns: GRID_COLUMNS,
    widgets: compactVertical(widgets),
  };
}

export function isDefaultLayout(layout: WorkspaceLayout): boolean {
  const base = defaultLayout();
  return JSON.stringify(mergeWithRegistry(layout).widgets) === JSON.stringify(base.widgets);
}

/** Stacked single-column fallback for narrow viewports (registry order). */
export function stackedLayout(layout: WorkspaceLayout): WorkspaceLayout {
  let y = 0;
  const widgets = WIDGET_DEFS.map((def) => {
    const current = layout.widgets.find((w) => w.id === def.id);
    const hidden = current?.hidden ?? false;
    const h = Math.max(def.minH, current?.h ?? def.defaultBox.h);
    const box: WidgetBox = { id: def.id, x: 0, y, w: GRID_COLUMNS, h, hidden };
    if (!hidden) y += h;
    return box;
  });
  return { version: LAYOUT_VERSION, columns: GRID_COLUMNS, widgets };
}

export function layoutRows(layout: WorkspaceLayout): number {
  return layout.widgets.filter(visible).reduce((max, w) => Math.max(max, w.y + w.h), 1);
}
