import { describe, expect, it } from "vitest";
import { decodeRle, encodeRle } from "../services/segmentation/mask-rle";
import { createTrackStore } from "../services/segmentation/track-store";

describe("player tracking", () => {
  it("round-trips masks through the tracker RLE format", () => {
    const m = new Uint8Array([255, 255, 0, 0, 255, 0]);
    const rle = encodeRle(m);
    expect(rle).toEqual([0, 2, 2, 1, 1]);
    expect(Array.from(decodeRle(rle, 3, 2))).toEqual(Array.from(m));
  });

  it("keeps independent players and drops stale masks after a correction", () => {
    const s = createTrackStore();
    const mk = (id: string, frame: number) => ({ trackingId: id, frame, width: 1, height: 1, alpha: new Uint8Array([255]), source: "propagated" as const, empty: false });
    s.upsertPlayer("p01");
    s.upsertPlayer("p02");
    s.put([mk("p01", 1), mk("p01", 2), mk("p01", 3), mk("p02", 2)]);
    s.put([{ ...mk("p01", 2), source: "manual" }], { dropAfter: true });
    expect(s.maskAt("p01", 3, 0)).toBeNull();
    expect(s.maskAt("p01", 2)?.source).toBe("manual");
    expect(s.maskAt("p02", 2)).not.toBeNull();
    expect(s.players()).toHaveLength(2);
  });
});
