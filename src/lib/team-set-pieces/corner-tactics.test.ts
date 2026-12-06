import { describe, expect, it } from "vitest";
import { analyseCornerTactics, setPieceTakers } from "./corner-tactics";
import type { DeliveryPoint } from "./analysis";

const pt = (id: string, y: number, endX: number | null, endY: number | null, won: boolean | null, playerId = "p1"): DeliveryPoint => ({
  id, matchId: "m", playerId, minute: 10, x: 99, y, endX, endY, won, long: null,
});

describe("corner tactics", () => {
  const pts = [
    pt("a", 2, 96, 34, true),   // left corner, near post → front
    pt("b", 2, 96, 34, false),  // front, lost
    pt("c", 2, 92, 70, true),   // far post → back
    pt("d", 98, 97, 50, false), // right corner, six-yard → centre
    pt("e", 98, null, null, null), // no target
  ];
  it("groups tagged targets into front/centre/back with win rates", () => {
    const r = analyseCornerTactics(pts);
    const z = Object.fromEntries(r.zones.map((x) => [x.key, x]));
    expect(z["front"]).toMatchObject({ count: 2, won: 1, lost: 1, winRate: 50 });
    expect(z["back"]).toMatchObject({ count: 1, won: 1 });
    expect(z["centre"]).toMatchObject({ count: 1, lost: 1, winRate: 0 });
    expect(r.noTarget).toBe(1);
    expect(r.bySide).toEqual({ left: 3, right: 1 });
  });
  it("filters by corner side without placing untagged targets", () => {
    const r = analyseCornerTactics(pts, "right");
    expect(r.corners.map((c) => c.id)).toEqual(["d"]);
    expect(r.noTarget).toBe(1);
  });
  it("ranks takers by successful deliveries over decided ones", () => {
    const t = setPieceTakers([pt("a", 2, 96, 34, true, "x"), pt("b", 2, 96, 34, null, "x")], [pt("f", 50, 90, 50, false, "y")]);
    expect(t[0]).toMatchObject({ playerId: "x", total: 2, successful: 1, successRate: 100 });
    expect(t[1]).toMatchObject({ playerId: "y", successRate: 0 });
  });
});
