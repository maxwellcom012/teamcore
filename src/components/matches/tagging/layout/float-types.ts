// Overlay ("floating window") mode types for the Tagging Workspace.
// Pure data + validation, no React, so the server validator and unit tests can
// share the exact same shapes as the UI.

export const FLOAT_VERSION = 1;
export const MIN_OPACITY = 0.2;
export const MAX_OPACITY = 1;
/** Collapsed windows show only their title bar. */
export const COLLAPSED_HEIGHT = 34;
export const MIN_WINDOW_W = 220;
export const MIN_WINDOW_H = 120;

export interface FloatWindowBox {
  id: string;
  /** Pixels from the left edge of the workspace surface. */
  x: number;
  /** Pixels from the top edge of the workspace surface. */
  y: number;
  w: number;
  h: number;
  /** 0.2 .. 1 — applied to the window shell, not to the video behind it. */
  opacity: number;
  /** Stacking order; higher is in front. */
  z: number;
  collapsed: boolean;
  hidden: boolean;
}

export type DockSide = "left" | "right";

export interface FloatLayout {
  version: number;
  dock: DockSide;
  windows: FloatWindowBox[];
}

export function clampOpacity(value: number): number {
  if (!Number.isFinite(value)) return MAX_OPACITY;
  return Math.min(MAX_OPACITY, Math.max(MIN_OPACITY, Math.round(value * 100) / 100));
}

export function isFloatWindowBox(value: unknown): value is FloatWindowBox {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v["id"] === "string" &&
    Number.isFinite(v["x"]) &&
    Number.isFinite(v["y"]) &&
    Number.isFinite(v["w"]) &&
    Number.isFinite(v["h"]) &&
    Number.isFinite(v["opacity"]) &&
    Number.isFinite(v["z"]) &&
    typeof v["collapsed"] === "boolean" &&
    typeof v["hidden"] === "boolean"
  );
}

export function isFloatLayout(value: unknown): value is FloatLayout {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  if (!Number.isFinite(v["version"])) return false;
  if (v["dock"] !== "left" && v["dock"] !== "right") return false;
  return Array.isArray(v["windows"]) && v["windows"].every(isFloatWindowBox);
}
