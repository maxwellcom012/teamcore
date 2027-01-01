import { describe, expect, it } from "vitest";
import { squareEndpoint } from "../editor/box-constraint";
import { ANNOTATION_LIBRARY } from "../editor/library";
import { createAnnotation, DEFAULT_STYLE } from "../editor/tools";

describe("perfect circle drawing", () => {
  it.each([[1280, 720], [640, 360], [720, 1280]])("keeps equal pixel diameters at %sx%s", (w, h) => {
    const start = { x: .4, y: .4 };
    const end = squareEndpoint(start, { x: .55, y: .5 }, w, h);
    const graphic = createAnnotation("ellipse", [start, end], { style: DEFAULT_STYLE, frame: 0, count: 0 });
    if (!graphic || !("box" in graphic)) throw new Error("Missing ellipse");
    expect(graphic.box.width * w).toBeCloseTo(graphic.box.height * h);
    expect(JSON.parse(JSON.stringify(graphic)).box).toEqual(graphic.box);
  });
  it.each([[-1,-1], [-1,1], [1,-1], [1,1]])("preserves the anchor and drag direction %s,%s", (sx, sy) => {
    const end = squareEndpoint({ x:.5,y:.5 }, { x:.5+sx*.1,y:.5+sy*.2 },1280,720);
    expect(Math.sign(end.x-.5)).toBe(sx);
    expect(Math.sign(end.y-.5)).toBe(sy);
    expect(Math.abs(end.x-.5)*1280).toBeCloseTo(Math.abs(end.y-.5)*720);
  });
  it("keeps circles within the picture without distorting them", () => {
    const end = squareEndpoint({x:.9,y:.9},{x:1,y:1},1280,720);
    expect(end.y).toBeCloseTo(1);
    expect((end.x-.9)*1280).toBeCloseTo((end.y-.9)*720);
  });
  it("constrains only the circle templates, leaving ellipses free", () => {
    for (const id of ["circle","highlight-circle"]) expect(ANNOTATION_LIBRARY.find(i=>i.id===id)?.constrainCircle).toBe(true);
    for (const id of ["ellipse","highlight-ellipse"]) expect(ANNOTATION_LIBRARY.find(i=>i.id===id)?.constrainCircle).toBeUndefined();
  });
  it("handles a stationary pointer and missing dimensions safely", () => {
    const p={x:.5,y:.5};
    expect(squareEndpoint(p,p,1280,720)).toEqual(p);
    expect(squareEndpoint(p,{x:.6,y:.7},0,0)).toEqual({x:.6,y:.7});
  });
});