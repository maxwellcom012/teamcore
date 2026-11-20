import { describe, expect, it } from "vitest";
import { applyView, boundWindow, frameWindow, orbitYaw, stageFrame, windowAt } from "./camera";
import { viewBoxFor } from "./model";

const vertical = viewBoxFor("full", "vertical");
const horizontal = viewBoxFor("full", "horizontal");
const corners = (b: { x: number; y: number; w: number; h: number }) => [
  { x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x, y: b.y + b.h }, { x: b.x + b.w, y: b.y + b.h },
];
const inside = (f: { x: number; y: number; w: number; h: number }, p: { x: number; y: number }) =>
  p.x >= f.x - 1e-6 && p.x <= f.x + f.w + 1e-6 && p.y >= f.y - 1e-6 && p.y <= f.y + f.h + 1e-6;

describe("tactics board camera", () => {
  it("vertical boards get a 4:5 frame centred on the pitch; horizontal boards keep theirs", () => {
    const f = stageFrame(vertical);
    expect(f.w / f.h).toBeCloseTo(0.8);
    expect(f.x + f.w / 2).toBeCloseTo(vertical.x + vertical.w / 2);
    expect(stageFrame(horizontal)).toEqual(horizontal);
  });

  it("follow camera on a vertical pitch keeps both touchlines in shot", () => {
    const f = stageFrame(vertical);
    for (const p of [{ x: 0, y: 0 }, { x: 68, y: 105 }, { x: 10, y: 90 }]) {
      const v = frameWindow(boundWindow(windowAt(p, 1.2, f), f, vertical, true), f);
      expect(v.k).toBeGreaterThan(1);
      for (const c of corners(vertical)) {
        const q = applyView(v, f, c);
        expect(q.x).toBeGreaterThanOrEqual(f.x - 1e-6);
        expect(q.x).toBeLessThanOrEqual(f.x + f.w + 1e-6);
      }
    }
  });

  it("zoomed camera never shows past the run-off beyond the goal line", () => {
    const f = stageFrame(vertical);
    const win = boundWindow(windowAt({ x: 34, y: -40 }, 1.2, f), f, vertical, true);
    expect(win.y).toBeCloseTo(vertical.y);
  });

  it("orbit keeps the whole pitch inside the frame at every angle", () => {
    for (const vb of [vertical, horizontal]) {
      const f = stageFrame(vb);
      for (const yaw of [-12, -6, 0, 7, 12]) {
        const v = frameWindow(boundWindow(vb, f, vb, false), f, yaw);
        for (const c of corners(vb)) expect(inside(f, applyView(v, f, c))).toBe(true);
      }
    }
  });

  it("orbit sweeps smoothly from -12° to +12° over the animation", () => {
    expect(orbitYaw(0, 6)).toBeCloseTo(-12);
    expect(orbitYaw(3, 6)).toBeCloseTo(0);
    expect(orbitYaw(6, 6)).toBeCloseTo(12);
    expect(orbitYaw(2, 0)).toBe(0);
  });
});

import { playableDoc as __playable } from "./model";
import { describe as __d, it as __it, expect as __e } from "vitest";
__d("skipped stages", () => {
  __it("are removed from playback but kept in the edit board", () => {
    const doc = { stages: [{ positions: {}, arrows: [] }, { positions: {}, arrows: [], skip: true }, { positions: {}, arrows: [] }], items: [], markings: [{ id: "m", itemIds: [], style: "line", color: "x", startStage: 2 }] } as never as Parameters<typeof __playable>[0];
    const p = __playable(doc);
    __e(p.stages.length).toBe(2);
    __e(doc.stages.length).toBe(3);
    __e(p.markings![0]!.startStage).toBe(1);
  });
});
