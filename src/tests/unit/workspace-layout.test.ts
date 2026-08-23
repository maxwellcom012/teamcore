import { describe, expect, it } from "vitest";
import {
  compactVertical,
  isDefaultLayout,
  layoutRows,
  mergeWithRegistry,
  moveWidget,
  reorderWidget,
  resizeWidget,
  resolveCollisions,
  setWidgetHidden,
  stackedLayout,
} from "@/components/matches/tagging/layout/layout-engine";
import { defaultLayout, WIDGET_DEFS } from "@/components/matches/tagging/layout/widget-registry";
import { GRID_COLUMNS } from "@/components/matches/tagging/layout/layout-types";

const box = (id: string, x: number, y: number, w: number, h: number) => ({
  id,
  x,
  y,
  w,
  h,
  hidden: false,
});

describe("layout engine", () => {
  it("default layout is registry-complete and stable through merge", () => {
    const base = defaultLayout();
    expect(base.widgets).toHaveLength(WIDGET_DEFS.length);
    expect(isDefaultLayout(base)).toBe(true);
    expect(mergeWithRegistry(base).widgets).toEqual(base.widgets);
  });

  it("pushes colliding widgets downwards", () => {
    const widgets = [box("a", 0, 0, 6, 4), box("b", 0, 0, 6, 4)];
    const out = resolveCollisions(widgets, "a");
    expect(out.find((w) => w.id === "b")?.y).toBe(4);
  });

  it("compacts vertical gaps", () => {
    const out = compactVertical([box("a", 0, 5, 12, 3)]);
    expect(out[0]?.y).toBe(0);
  });

  it("clamps a move inside the grid and respects minimums on resize", () => {
    const moved = moveWidget(defaultLayout(), "pitch", { x: 99, y: -4 });
    const pitch = moved.widgets.find((w) => w.id === "pitch")!;
    expect(pitch.x + pitch.w).toBeLessThanOrEqual(GRID_COLUMNS);
    expect(pitch.y).toBeGreaterThanOrEqual(0);

    const resized = resizeWidget(moved, "pitch", { w: 1, h: 1 });
    const after = resized.widgets.find((w) => w.id === "pitch")!;
    const def = WIDGET_DEFS.find((d) => d.id === "pitch")!;
    expect(after.w).toBe(def.minW);
    expect(after.h).toBe(def.minH);
  });

  it("hides and restores hideable widgets only", () => {
    const hidden = setWidgetHidden(defaultLayout(), "timeline", true);
    expect(hidden.widgets.find((w) => w.id === "timeline")?.hidden).toBe(true);

    const restored = setWidgetHidden(hidden, "timeline", false);
    expect(restored.widgets.find((w) => w.id === "timeline")?.hidden).toBe(false);

    const pitchHidden = setWidgetHidden(defaultLayout(), "pitch", true);
    expect(pitchHidden.widgets.find((w) => w.id === "pitch")?.hidden).toBe(false);
  });

  it("swaps positions when reordering", () => {
    const base = defaultLayout();
    const before = base.widgets.find((w) => w.id === "focus-bar")!;
    const out = reorderWidget(base, "focus-bar", -1);
    expect(out.widgets.find((w) => w.id === "focus-bar")!.y).not.toBe(before.y);
  });

  it("falls back to a single stacked column", () => {
    const stacked = stackedLayout(defaultLayout());
    expect(stacked.widgets.every((w) => w.x === 0 && w.w === GRID_COLUMNS)).toBe(true);
    expect(layoutRows(stacked)).toBeGreaterThan(0);
  });

  it("recovers from malformed stored layouts and unknown widget ids", () => {
    expect(mergeWithRegistry(null).widgets).toEqual(defaultLayout().widgets);
    const merged = mergeWithRegistry({
      version: 1,
      columns: 12,
      widgets: [box("ghost-widget", 0, 0, 4, 4), box("pitch", 1, 1, 5, 12)],
    });
    expect(merged.widgets.some((w) => w.id === "ghost-widget")).toBe(false);
    expect(merged.widgets).toHaveLength(WIDGET_DEFS.length);
  });
});
