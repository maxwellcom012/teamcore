// Default floating-window geometry per widget, plus the overlay presets.
// Kept apart from the grid registry so grid behaviour is untouched.

import { FLOAT_VERSION, type FloatLayout, type FloatWindowBox } from "./float-types";
import { WIDGET_DEFS, type WidgetId } from "./widget-registry";

type FloatSeed = Omit<FloatWindowBox, "id">;

const SEEDS: Record<WidgetId, FloatSeed> = {
  video: { x: 0, y: 0, w: 1280, h: 720, opacity: 1, z: 1, collapsed: false, hidden: false },
  pitch: { x: 620, y: 150, w: 560, h: 440, opacity: 0.45, z: 5, collapsed: false, hidden: false },
  "side-panel": {
    x: 24,
    y: 150,
    w: 400,
    h: 540,
    opacity: 0.85,
    z: 6,
    collapsed: false,
    hidden: false,
  },
  "match-header": {
    x: 24,
    y: 16,
    w: 640,
    h: 130,
    opacity: 0.8,
    z: 4,
    collapsed: false,
    hidden: false,
  },
  "event-palette": {
    x: 24,
    y: 130,
    w: 340,
    h: 420,
    opacity: 0.9,
    z: 4,
    collapsed: false,
    hidden: true,
  },
  "focus-bar": { x: 700, y: 16, w: 500, h: 90, opacity: 0.8, z: 3, collapsed: false, hidden: true },
  timeline: { x: 24, y: 560, w: 900, h: 260, opacity: 0.9, z: 2, collapsed: false, hidden: true },
};

export function floatSeed(id: WidgetId): FloatSeed {
  return SEEDS[id];
}

export function defaultFloatLayout(): FloatLayout {
  return {
    version: FLOAT_VERSION,
    dock: "right",
    windows: WIDGET_DEFS.map((d) => ({ id: d.id, ...SEEDS[d.id] })),
  };
}

export type FloatPresetId = "video-first" | "pitch-over-video" | "panels";

export const FLOAT_PRESETS: { id: FloatPresetId; label: string; hint: string }[] = [
  { id: "video-first", label: "Video first", hint: "Video only, pitch on demand" },
  { id: "pitch-over-video", label: "Pitch over video", hint: "Translucent pitch on the clip" },
  { id: "panels", label: "Pitch + details", hint: "Pitch, details and palette floating" },
];

function withOverrides(over: Partial<Record<WidgetId, Partial<FloatSeed>>>): FloatLayout {
  const base = defaultFloatLayout();
  return {
    ...base,
    windows: base.windows.map((w) => ({ ...w, ...(over[w.id as WidgetId] ?? {}) })),
  };
}

export function floatPresetLayout(preset: FloatPresetId): FloatLayout {
  if (preset === "video-first") {
    return withOverrides({
      pitch: { hidden: true },
      "side-panel": { hidden: false, opacity: 0.85 },
      "match-header": { hidden: false, opacity: 0.7 },
      "event-palette": { hidden: true },
      "focus-bar": { hidden: true },
      timeline: { hidden: true },
    });
  }
  if (preset === "panels") {
    return withOverrides({
      pitch: { hidden: false, opacity: 0.85, x: 620, y: 120, w: 620, h: 440 },
      "side-panel": { hidden: false, opacity: 0.95 },
      "event-palette": { hidden: false, opacity: 0.95 },
      timeline: { hidden: false, opacity: 0.9 },
    });
  }
  return withOverrides({ pitch: { hidden: false, opacity: 0.4 } });
}
