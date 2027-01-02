import { describe, expect, it } from "vitest";
import type { Annotation, AnnotationScene } from "../core/contracts/telestration-engine";
import { emptyScene } from "../editor/document";
import { addPause, draggedPause, clipPieces, fromPresentation, patchPause, piecesDuration, posed, presentAt, presented, removePause, shownAt, spanOf, trackOffset, withTrackKey, withoutTrackKey, pausesOf } from "../editor/timing";

const fps = 25;
const style = { stroke: "#fff", strokeWidth: 4, opacity: 1, fillOpacity: 0.2, dash: "solid", arrowHeads: "end" } as const;
const ring = (patch: Partial<Annotation> = {}): Annotation => ({ id: "r", name: "Ring", kind: "ring", layer: "ground", style, locked: false, hidden: false, startFrame: 50, endFrame: 99, box: { x: 0.4, y: 0.4, width: 0.1, height: 0.05, rotation: 0 }, ...patch } as Annotation);
const pauses = [{ id: "p", frame: 50, seconds: 3 }];

describe("pause blocks and presentation time", () => {
  it("a three second pause on a frame makes everything after it three seconds later", () => {
    expect(presentAt(pauses, fps, 25)).toBe(1);
    expect(presentAt(pauses, fps, 50)).toBe(2);
    expect(presentAt(pauses, fps, 50, 1.5)).toBe(3.5);
    expect(presentAt(pauses, fps, 50, 99)).toBe(5);
    expect(presentAt(pauses, fps, 75)).toBe(6);
  });
  it("finds the frame and the place inside the pause for a presentation time", () => {
    expect(fromPresentation(pauses, fps, 1)).toMatchObject({ frame: 25, hold: 0, pause: null });
    expect(fromPresentation(pauses, fps, 3.5)).toMatchObject({ frame: 50, hold: 1.5 });
    expect(fromPresentation(pauses, fps, 6)).toMatchObject({ frame: 75, pause: null });
    // Straight after the pause the same frame is shown with the pause fully played.
    expect(fromPresentation(pauses, fps, 5.01)).toMatchObject({ frame: 50, hold: 3, pause: null });
  });
  it("a graphic drawn on the paused frame stays for the whole pause; a delay moves only its appearance", () => {
    const whole = spanOf(ring({ startFrame: 50, endFrame: 50 }), pauses, fps);
    expect(whole.start).toBe(2);
    expect(whole.end).toBeCloseTo(5.04);
    const late = presented(ring({ startFrame: 50, endFrame: 50, startHold: 1 }), pauses, fps);
    expect(shownAt(late, 2.5, fps)).toBe(false);
    expect(shownAt(late, 3.2, fps)).toBe(true);
    const early = presented(ring({ startFrame: 50, endFrame: 50, endHold: 2 }), pauses, fps);
    expect(shownAt(early, 3.9, fps)).toBe(true);
    expect(shownAt(early, 4.1, fps)).toBe(false);
  });
  it("without pauses nothing changes", () => {
    const a = ring();
    expect(presented(a, [], fps)).toBe(a);
    expect(shownAt(a, 2, fps)).toBe(true);
    expect(shownAt(a, 4, fps)).toBe(false);
  });
  it("keeps one pause per frame, limits its length and carries timed graphics when it moves", () => {
    let scene: AnnotationScene = { ...emptyScene("clip"), annotations: [ring({ startFrame: 50, endFrame: 50, startHold: 1 })] };
    scene = addPause({ id: "a", frame: 50, seconds: 99 })(scene);
    scene = addPause({ id: "b", frame: 50, seconds: 2 })(scene);
    expect(pausesOf(scene)).toEqual([{ id: "b", frame: 50, seconds: 2 }]);
    scene = patchPause("b", { frame: 80 })(scene);
    expect(scene.annotations[0]).toMatchObject({ startFrame: 80, endFrame: 80, startHold: 1 });
    scene = removePause("b")(scene);
    expect(scene.pauses).toEqual([]);
    expect(scene.annotations[0]!.startHold).toBeUndefined();
  });
  it("splits a clip into running video and held stills, in order", () => {
    const pieces = clipPieces([{ id: "x", frame: 10, seconds: 9 }, ...pauses], fps, 1, 4);
    expect(pieces.map((p) => p.kind)).toEqual(["play", "hold", "play"]);
    expect(pieces[0]).toMatchObject({ from: 1, to: 2, present: 10 });
    expect(pieces[1]).toMatchObject({ at: 2, frame: 50, seconds: 3, present: 11 });
    expect(pieces[2]).toMatchObject({ from: 2, to: 4, present: 14 });
    expect(piecesDuration(pieces)).toBe(6);
    expect(clipPieces(pauses, fps, 2, 4)[0]!.kind).toBe("hold");
    expect(clipPieces(pauses, fps, 0, 2)).toHaveLength(1);
  });
});

describe("following a player", () => {
  it("glides in a straight line between key points and holds outside them", () => {
    const track = withTrackKey(withTrackKey(undefined, { frame: 100, dx: 0.2, dy: 0 }), { frame: 0, dx: 0, dy: 0 });
    expect(trackOffset(track, -5)).toEqual({ dx: 0, dy: 0 });
    expect(trackOffset(track, 50).dx).toBeCloseTo(0.1);
    expect(trackOffset(track, 400)).toEqual({ dx: 0.2, dy: 0 });
    expect(withTrackKey(track, { frame: 100, dx: 0.3, dy: 0.1 })).toHaveLength(2);
    expect(withoutTrackKey(track, 100)).toHaveLength(1);
  });
  it("moves the graphic without changing where it was drawn", () => {
    const a = ring({ track: [{ frame: 0, dx: 0, dy: 0 }, { frame: 10, dx: 0.1, dy: 0.05 }] });
    const moved = posed(a, 10);
    expect("box" in moved && moved.box.x).toBeCloseTo(0.5);
    expect("box" in a && a.box.x).toBe(0.4);
    expect(posed(ring(), 10)).toEqual(ring());
  });
});


describe("direct freeze-frame editing", () => {
  it("end grip changes inserted hold duration, not the source frame", () => {
    expect(draggedPause(pauses, pauses[0]!, fps, 20, "end", 2)).toEqual({ frame: 50, seconds: 5 });
    expect(draggedPause(pauses, pauses[0]!, fps, 20, "end", -10)).toEqual({ frame: 50, seconds: 0.5 });
  });
  it("start grip preserves the output end while moving the source anchor", () => {
    const next = draggedPause(pauses, pauses[0]!, fps, 20, "start", 1);
    expect(next).toEqual({ frame: 75, seconds: 2 });
    expect(next.frame / fps + next.seconds).toBe(5);
  });
  it("moving keeps duration and accounts for earlier inserted holds", () => {
    const second = { id: "second", frame: 200, seconds: 2 };
    expect(draggedPause([...pauses, second], second, fps, 20, "move", 1)).toEqual({ frame: 225, seconds: 2 });
    expect(draggedPause(pauses, pauses[0]!, fps, 20, "move", -20)).toEqual({ frame: 0, seconds: 3 });
    expect(draggedPause(pauses, pauses[0]!, fps, 20, "move", 50).frame).toBe(499);
  });
  it("shrinking clamps attached graphic offsets and export uses the same hold length", () => {
    const scene = addPause(pauses[0]!)( { ...emptyScene("c"), annotations: [ring({ startFrame: 50, endFrame: 50, startHold: 2, endHold: 2.5 })] });
    const next = patchPause("p", { seconds: 1 })(scene);
    expect(next.annotations[0]?.startHold).toBe(1);
    expect(next.annotations[0]?.endHold).toBe(1);
    expect(piecesDuration(clipPieces(pausesOf(next), fps, 0, 10))).toBe(11);
  });
  it("moving carries pause-only graphics without changing geometry, and rejects occupied frames", () => {
    const scene = { ...emptyScene("c"), annotations: [ring({ startFrame: 50, endFrame: 50 })], pauses: [...pauses, { id: "other", frame: 100, seconds: 1 }] };
    const next = patchPause("p", { frame: 75 })(scene);
    expect(next.annotations[0]?.startFrame).toBe(75);
    expect(next.annotations[0]?.endFrame).toBe(75);
    expect(next.annotations[0]).toMatchObject({ box: { x: 0.4, y: 0.4, width: 0.1, height: 0.05, rotation: 0 } });
    expect(patchPause("p", { frame: 100 })(scene)).toBe(scene);
  });
});
