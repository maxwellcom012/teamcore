import { describe, expect, it } from "vitest";
import { parseBoard, positionAt, serializeBoard, STAGE_SECONDS, type BoardDoc } from "./model";

const doc: BoardDoc = {
  version: 1, pitch: "full", style: "token",
  items: [{ id: "p", kind: "player" }],
  stages: [
    { positions: { p: { x: 0, y: 0 } }, arrows: [] },
    { positions: { p: { x: 10, y: 0 } }, arrows: [] },
  ],
};

describe("tactics board", () => {
  it("starts and ends exactly on stage positions", () => {
    expect(positionAt(doc, "p", 0)).toEqual({ x: 0, y: 0 });
    expect(positionAt(doc, "p", STAGE_SECONDS)).toEqual({ x: 10, y: 0 });
  });
  it("follows a curved run arrow off the straight line", () => {
    const curved = { ...doc, stages: [doc.stages[0], { ...doc.stages[1], arrows: [{ id: "a", kind: "run" as const, from: { x: 0, y: 0 }, to: { x: 10, y: 0 }, bend: 0.3 }] }] };
    expect(Math.abs(positionAt(curved, "p", STAGE_SECONDS / 2)!.y)).toBeGreaterThan(1);
  });
  it("round-trips saved boards", () => {
    expect(parseBoard(serializeBoard(doc))).toEqual(doc);
    expect(parseBoard("plain description")).toBeNull();
  });
});
