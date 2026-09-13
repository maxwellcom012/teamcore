import { describe, expect, it } from "vitest";
import {
  bringToFront,
  clampWindow,
  mergeFloatWithRegistry,
  moveWindow,
  resizeWindow,
  setDock,
  setWindowHidden,
  setWindowOpacity,
} from "@/components/matches/tagging/layout/float-engine";
import {
  defaultFloatLayout,
  floatPresetLayout,
} from "@/components/matches/tagging/layout/float-registry";
import {
  MIN_OPACITY,
  MIN_WINDOW_H,
  MIN_WINDOW_W,
} from "@/components/matches/tagging/layout/float-types";
import { WIDGET_DEFS } from "@/components/matches/tagging/layout/widget-registry";

const surface = { width: 1200, height: 700 };

describe("overlay (floating window) engine", () => {
  it("default overlay layout covers the whole registry", () => {
    const base = defaultFloatLayout();
    expect(base.windows).toHaveLength(WIDGET_DEFS.length);
    expect(base.dock).toBe("right");
  });

  it("keeps a window inside the surface and above the minimum size", () => {
    const clamped = clampWindow(
      { id: "pitch", x: -80, y: 9999, w: 10, h: 10, opacity: 5, z: 1, collapsed: false, hidden: false },
      surface,
    );
    expect(clamped.x).toBe(0);
    expect(clamped.w).toBe(MIN_WINDOW_W);
    expect(clamped.h).toBe(MIN_WINDOW_H);
    expect(clamped.y).toBeLessThanOrEqual(surface.height - MIN_WINDOW_H);
    expect(clamped.opacity).toBe(1);
  });

  it("moves and resizes within bounds", () => {
    const moved = moveWindow(defaultFloatLayout(), "pitch", { x: 5000, y: 5000 }, surface);
    const pitch = moved.windows.find((w) => w.id === "pitch")!;
    expect(pitch.x + pitch.w).toBeLessThanOrEqual(surface.width);
    expect(pitch.y + pitch.h).toBeLessThanOrEqual(surface.height);

    const resized = resizeWindow(moved, "pitch", { w: 1, h: 1 }, surface);
    const after = resized.windows.find((w) => w.id === "pitch")!;
    expect(after.w).toBe(MIN_WINDOW_W);
    expect(after.h).toBe(MIN_WINDOW_H);
  });

  it("clamps opacity to the readable range", () => {
    const low = setWindowOpacity(defaultFloatLayout(), "pitch", 0.01);
    expect(low.windows.find((w) => w.id === "pitch")?.opacity).toBe(MIN_OPACITY);
    const high = setWindowOpacity(defaultFloatLayout(), "pitch", 3);
    expect(high.windows.find((w) => w.id === "pitch")?.opacity).toBe(1);
  });

  it("brings a window to the front and toggles the dock side", () => {
    const base = defaultFloatLayout();
    const front = bringToFront(base, "match-header");
    const top = Math.max(...base.windows.map((w) => w.z));
    expect(front.windows.find((w) => w.id === "match-header")!.z).toBeGreaterThan(top - 1);
    expect(setDock(base, "left").dock).toBe("left");
  });

  it("hides and restores windows", () => {
    const hidden = setWindowHidden(defaultFloatLayout(), "pitch", true);
    expect(hidden.windows.find((w) => w.id === "pitch")?.hidden).toBe(true);
    expect(setWindowHidden(hidden, "pitch", false).windows.find((w) => w.id === "pitch")?.hidden).toBe(
      false,
    );
  });

  it("recovers malformed stored overlay layouts and drops unknown ids", () => {
    expect(mergeFloatWithRegistry(null).windows).toEqual(defaultFloatLayout().windows);
    const merged = mergeFloatWithRegistry({
      version: 1,
      dock: "left",
      windows: [
        { id: "ghost", x: 0, y: 0, w: 300, h: 300, opacity: 1, z: 1, collapsed: false, hidden: false },
        { id: "pitch", x: 10, y: 10, w: 400, h: 300, opacity: 0.5, z: 2, collapsed: false, hidden: false },
      ],
    });
    expect(merged.windows.some((w) => w.id === "ghost")).toBe(false);
    expect(merged.windows).toHaveLength(WIDGET_DEFS.length);
    expect(merged.dock).toBe("left");
  });

  it("overlay presets stay registry-complete", () => {
    for (const preset of ["video-first", "pitch-over-video", "panels"] as const) {
      const layout = floatPresetLayout(preset);
      expect(layout.windows).toHaveLength(WIDGET_DEFS.length);
      expect(layout.windows.every((w) => w.opacity >= MIN_OPACITY && w.opacity <= 1)).toBe(true);
    }
    expect(floatPresetLayout("video-first").windows.find((w) => w.id === "pitch")?.hidden).toBe(true);
    expect(
      floatPresetLayout("pitch-over-video").windows.find((w) => w.id === "pitch")?.opacity,
    ).toBeLessThan(0.6);
  });
});
