// Comparing several players must never paint two of them the same colour.

import { describe, expect, it } from "vitest";
import { seriesColor, seriesColors } from "@/components/radar/colors";

describe("radar series colours", () => {
  it("gives every series in one chart a distinct colour", () => {
    const ids = ["p-a", "p-b", "p-c", "p-d", "p-e"];
    const map = seriesColors(ids);
    const used = ids.map((id) => map[id]!);
    expect(new Set(used).size).toBe(ids.length);
  });

  it("stays stable for the same set and keeps single-series colours deterministic", () => {
    const ids = ["x1", "x2", "x3"];
    expect(seriesColors(ids)).toEqual(seriesColors(ids));
    expect(seriesColors(["only"]).only).toBe(seriesColor("only"));
  });

  it("handles duplicate ids without dropping a slot", () => {
    const map = seriesColors(["a", "a", "b"]);
    expect(Object.keys(map)).toHaveLength(2);
    expect(map.a).not.toBe(map.b);
  });
});
