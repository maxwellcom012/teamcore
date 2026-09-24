import { describe, expect, it } from "vitest";
import { add, createEditorStore, duplicate, emptyScene, remove, reorder, translate, update } from "../editor/document";
import { createAnnotation } from "../editor/tools";
import { cubicAt, defaultControls } from "../editor/geometry";
import { isVisibleAt, type CurveAnnotation } from "../core/contracts/telestration-engine";
import { DEFAULT_STYLE } from "../editor/tools";

const ctx = { style: DEFAULT_STYLE, frame: 100, count: 0 };
const make = (tool: Parameters<typeof createAnnotation>[0], pts = [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.4 }]) => createAnnotation(tool, pts, ctx)!;

describe("annotation editor", () => {
  it("creates every tactical tool as an independent object", () => {
    const tools = ["arrow", "curved_arrow", "dashed_arrow", "line", "pen", "rectangle", "ellipse", "spotlight", "measurement", "text", "label"] as const;
    const ids = new Set(tools.map((t) => make(t).id));
    expect(ids.size).toBe(tools.length);
    expect(make("dashed_arrow").style.dash).toBe("dashed");
    expect(createAnnotation("polygon", [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], ctx)?.kind).toBe("polygon");
  });

  it("curved arrows carry start, two control points and end that change the curve", () => {
    const curve = make("curved_arrow") as CurveAnnotation;
    expect(curve.points).toHaveLength(4);
    const mid = cubicAt(...curve.points, 0.5);
    const moved = { ...curve, points: [curve.points[0], { x: 0.1, y: 0.9 }, { x: 0.5, y: 0.9 }, curve.points[3]] as const };
    const midMoved = cubicAt(...moved.points, 0.5);
    expect(midMoved.y).toBeGreaterThan(mid.y + 0.2);
    const [c1] = defaultControls({ x: 0, y: 0 }, { x: 1, y: 0 });
    expect(c1.y).not.toBe(0);
  });

  it("records one undo step per gesture and undo/redo round-trips", () => {
    const store = createEditorStore(emptyScene("clip"));
    const arrow = make("arrow");
    store.apply(add(arrow));
    store.begin();
    for (let i = 1; i <= 50; i += 1) store.preview(update([arrow.id], (a) => translate(a, 0.001, 0)));
    store.end();
    const moved = store.get().scene.annotations[0]!;
    expect("points" in moved && moved.points[0]!.x).toBeCloseTo(0.15);
    store.undo();
    expect(store.get().scene.annotations[0]).toEqual(arrow);
    store.undo();
    expect(store.get().scene.annotations).toHaveLength(0);
    expect(store.get().canUndo).toBe(false);
    store.redo();
    store.redo();
    expect(store.get().scene.annotations[0]).toEqual(moved);
    // A new change clears redo.
    store.undo();
    store.apply(remove([arrow.id]));
    expect(store.get().canRedo).toBe(false);
  });

  it("duplicates, reorders, and never deletes locked objects", () => {
    const store = createEditorStore(emptyScene("clip"));
    const a = make("rectangle");
    const b = make("ellipse");
    store.apply(add(a));
    store.apply(add(b));
    const { change, newIds } = duplicate([a.id]);
    store.apply(change);
    expect(store.get().scene.annotations.map((x) => x.id)).toEqual([a.id, newIds[0], b.id]);
    store.apply(reorder([a.id], "front"));
    expect(store.get().scene.annotations.at(-1)!.id).toBe(a.id);
    store.apply(reorder([a.id], "backward"));
    expect(store.get().scene.annotations.at(-2)!.id).toBe(a.id);
    store.apply(update([b.id], (x) => ({ ...x, locked: true })));
    store.apply(remove([b.id, a.id]));
    expect(store.get().scene.annotations.map((x) => x.id)).toEqual([newIds[0], b.id]);
  });

  it("shows objects only on their frames and respects hidden", () => {
    const a = { ...make("arrow"), startFrame: 100, endFrame: 150 };
    expect(isVisibleAt(a, 99)).toBe(false);
    expect(isVisibleAt(a, 100)).toBe(true);
    expect(isVisibleAt(a, 150)).toBe(true);
    expect(isVisibleAt(a, 151)).toBe(false);
    expect(isVisibleAt({ ...a, endFrame: null }, 99999)).toBe(true);
    expect(isVisibleAt({ ...a, hidden: true }, 120)).toBe(false);
  });
});
