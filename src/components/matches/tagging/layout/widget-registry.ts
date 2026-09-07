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
    id: "video",
    title: "Video player",
    order: 2,
    minW: 3,
    minH: 8,
    canHide: true,
    defaultBox: { x: 0, y: 5, w: 5, h: 22 },
  },
  {
    id: "pitch",
    title: "Pitch",
    order: 3,
    minW: 4,
    minH: 10,
    canHide: false,
    defaultBox: { x: 5, y: 5, w: 4, h: 22 },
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
    id: "event-palette",
    title: "Event palette",
    order: 5,
    minW: 2,
    minH: 6,
    canHide: true,
    defaultBox: { x: 0, y: 27, w: 3, h: 14 },
  },
  {
    id: "timeline",
    title: "Event timeline",
    order: 6,
    minW: 4,
    minH: 5,
    canHide: true,
    defaultBox: { x: 3, y: 27, w: 9, h: 14 },
  },
] as const;

/** Preset arrangements offered in the layout toolbar. */
export type LayoutPresetId = "analyst" | "focus" | "classic";

export const LAYOUT_PRESETS: { id: LayoutPresetId; label: string; hint: string }[] = [
  { id: "analyst", label: "Analyst (video + pitch)", hint: "Video left, pitch beside it" },
  { id: "focus", label: "Focus: video + pitch", hint: "Hide timeline & focus bar" },
  { id: "classic", label: "Classic (pitch first)", hint: "Palette left, pitch centre" },
];

function boxes(entries: Array<[WidgetId, number, number, number, number, boolean?]>): WidgetBox[] {
  const map = new Map(entries.map(([id, x, y, w, h, hidden]) => [id, { x, y, w, h, hidden }]));
  return WIDGET_DEFS.map((d) => {
    const b = map.get(d.id);
    return b
      ? { id: d.id, x: b.x, y: b.y, w: b.w, h: b.h, hidden: b.hidden ?? false }
      : { id: d.id, ...d.defaultBox, hidden: false };
  });
}

export function presetLayout(preset: LayoutPresetId): WorkspaceLayout {
  if (preset === "focus") {
    return {
      version: LAYOUT_VERSION,
      columns: GRID_COLUMNS,
      widgets: boxes([
        ["match-header", 0, 0, 12, 3],
        ["focus-bar", 0, 0, 12, 2, true],
        ["video", 0, 3, 6, 24],
        ["pitch", 6, 3, 4, 24],
        ["side-panel", 10, 3, 2, 24],
        ["event-palette", 0, 27, 12, 8],
        ["timeline", 0, 35, 12, 10, true],
      ]),
    };
  }
  if (preset === "classic") {
    return {
      version: LAYOUT_VERSION,
      columns: GRID_COLUMNS,
      widgets: boxes([
        ["match-header", 0, 0, 12, 3],
        ["focus-bar", 0, 3, 12, 2],
        ["event-palette", 0, 5, 2, 22],
        ["pitch", 2, 5, 7, 22],
        ["side-panel", 9, 5, 3, 22],
        ["video", 0, 27, 6, 14],
        ["timeline", 6, 27, 6, 14],
      ]),
    };
  }
  return defaultLayout();
}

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
