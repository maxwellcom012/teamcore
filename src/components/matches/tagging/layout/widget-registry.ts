// Registry of Tagging Workspace widgets. Adding a future widget (e.g. a video
// player) means adding one entry here — the grid engine, the layout store and
// the persistence layer need no changes.

import { GRID_COLUMNS, type WidgetBox, type WorkspaceLayout, LAYOUT_VERSION } from "./layout-types";

export type WidgetId =
  | "match-header"
  | "focus-bar"
  | "event-palette"
  | "pitch"
  | "side-panel"
  | "timeline"
  | "video";

export interface WidgetDef {
  id: WidgetId;
  title: string;
  /** Order used for the mobile/stacked fallback and the restore list. */
  order: number;
  minW: number;
  minH: number;
  canHide: boolean;
  defaultBox: Omit<WidgetBox, "id" | "hidden">;
}

/** Default arrangement is video-first (the analyst always works from the clip
 *  now that video lives inside the app): video left, pitch beside it, event /
 *  player panel right, palette + timeline underneath. */
export const WIDGET_DEFS: readonly WidgetDef[] = [
  {
    id: "match-header",
    title: "Match & clock",
    order: 0,
    minW: 4,
    minH: 2,
    canHide: false,
    defaultBox: { x: 0, y: 0, w: 12, h: 3 },
  },
  {
    id: "focus-bar",
    title: "Focus mode",
    order: 1,
    minW: 3,
    minH: 2,
    canHide: true,
    defaultBox: { x: 0, y: 3, w: 12, h: 2 },
  },
  {
    id: "event-palette",
    title: "Event palette",
    order: 2,
    minW: 2,
    minH: 6,
    canHide: true,
    defaultBox: { x: 0, y: 5, w: 2, h: 22 },
  },
  {
    id: "pitch",
    title: "Pitch",
    order: 3,
    minW: 4,
    minH: 10,
    canHide: false,
    defaultBox: { x: 2, y: 5, w: 7, h: 22 },
  },
  {
    id: "side-panel",
    title: "Event details / players",
    order: 4,
    minW: 2,
    minH: 8,
    canHide: true,
    defaultBox: { x: 9, y: 5, w: 3, h: 22 },
  },
  {
    id: "video",
    title: "Video player",
    order: 5,
    minW: 3,
    minH: 8,
    canHide: true,
    defaultBox: { x: 0, y: 27, w: 6, h: 14 },
  },
  {
    id: "timeline",
    title: "Event timeline",
    order: 6,
    minW: 4,
    minH: 5,
    canHide: true,
    defaultBox: { x: 6, y: 27, w: 6, h: 14 },
  },
] as const;

export const WIDGET_DEF_MAP: Record<string, WidgetDef> = Object.fromEntries(
  WIDGET_DEFS.map((d) => [d.id, d]),
);

export function widgetDef(id: string): WidgetDef | undefined {
  return WIDGET_DEF_MAP[id];
}

export function defaultLayout(): WorkspaceLayout {
  return {
    version: LAYOUT_VERSION,
    columns: GRID_COLUMNS,
    widgets: WIDGET_DEFS.map((d) => ({ id: d.id, ...d.defaultBox, hidden: false })),
  };
}
