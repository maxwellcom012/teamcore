// Phase 1 — Tagging Workspace layout customization.
// Pure types + validation for the persistent widget grid. No React, no data
// access here so the shapes can be reused by the server validator and tests.

export const LAYOUT_VERSION = 1;
export const GRID_COLUMNS = 12;
/** One grid row in CSS pixels. Rows are the vertical quantum for drag/resize. */
export const GRID_ROW_HEIGHT = 26;
export const GRID_GAP = 8;
export const MAX_GRID_ROWS = 400;

export interface WidgetBox {
  id: string;
  /** Column index, 0 .. GRID_COLUMNS-1 */
  x: number;
  /** Row index, 0-based */
  y: number;
  /** Width in columns, >= 1 */
  w: number;
  /** Height in rows, >= 1 */
  h: number;
  hidden: boolean;
}

export interface WorkspaceLayout {
  version: number;
  columns: number;
  widgets: WidgetBox[];
}

export function isWidgetBox(value: unknown): value is WidgetBox {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v["id"] === "string" &&
    Number.isFinite(v["x"]) &&
    Number.isFinite(v["y"]) &&
    Number.isFinite(v["w"]) &&
    Number.isFinite(v["h"]) &&
    typeof v["hidden"] === "boolean"
  );
}

/**
 * Structural check only — unknown widget ids are dropped later by
 * `mergeWithRegistry`, which is the layer that knows the registry.
 */
export function isWorkspaceLayout(value: unknown): value is WorkspaceLayout {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  if (!Number.isFinite(v["version"]) || !Number.isFinite(v["columns"])) return false;
  if (!Array.isArray(v["widgets"])) return false;
  return v["widgets"].every(isWidgetBox);
}

export function clampBox(box: WidgetBox, minW: number, minH: number): WidgetBox {
  const w = Math.min(GRID_COLUMNS, Math.max(minW, Math.round(box.w)));
  const h = Math.max(minH, Math.min(MAX_GRID_ROWS, Math.round(box.h)));
  const x = Math.min(GRID_COLUMNS - w, Math.max(0, Math.round(box.x)));
  const y = Math.min(MAX_GRID_ROWS, Math.max(0, Math.round(box.y)));
  return { ...box, x, y, w, h };
}
