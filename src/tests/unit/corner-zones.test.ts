import { describe, expect, it } from "vitest";
import { cornerDeliveryZones, cornerZoneOf } from "@/lib/team-set-pieces/corner-zones";

const pt = (id: string, x: number, y: number, endX: number | null, endY: number | null) => ({
  id, matchId: "m", playerId: null, minute: 1, x, y, endX, endY, won: true, long: null,
});

describe("corner landing zones", () => {
  it("classifies only the tagged end point", () => {
    expect(cornerZoneOf({ x: 100, y: 0 }, { x: 97, y: 50 })).toBe("six_yard");
    expect(cornerZoneOf({ x: 100, y: 0 }, { x: 88, y: 50 })).toBe("penalty_spot");
    expect(cornerZoneOf({ x: 100, y: 0 }, { x: 90, y: 30 })).toBe("near_post");
    expect(cornerZoneOf({ x: 100, y: 0 }, { x: 90, y: 70 })).toBe("far_post");
    expect(cornerZoneOf({ x: 100, y: 0 }, { x: 92, y: 10 })).toBe("short");
    expect(cornerZoneOf({ x: 100, y: 0 }, { x: 78, y: 50 })).toBe("edge_of_box");
  });

  it("never places a corner without a target and mirrors corners against us", () => {
    const r = cornerDeliveryZones([pt("a", 0, 100, 3, 50), pt("b", 0, 0, null, null)], true);
    expect(r.noTarget).toBe(1);
    expect(r.classified[0].zone).toBe("six_yard");
  });
});
