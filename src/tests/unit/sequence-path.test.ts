// Phase 7.5 — professional sequence path rendering (presentation model).
//
// These tests pin the presentation contract only: the engine, taxonomy, stored
// coordinates and outcome classification are untouched.

import { describe, expect, it } from "vitest";
import {
  ARROW_EVERY,
  PATH_JOIN_TOLERANCE,
  buildSequencePath,
  inBox,
  inFinalThird,
  resolveOrderConfidence,
  type PathEvent,
} from "@/components/matches/sequences/sequence-path";

function pass(
  id: string,
  from: [number, number],
  to: [number, number],
  extra: Partial<PathEvent> = {},
): PathEvent {
  return {
    id,
    event_type: "pass",
    outcome: "successful",
    x_start: from[0],
    y_start: from[1],
    x_end: to[0],
    y_end: to[1],
    minute: 10,
    second: 0,
    ...extra,
  };
}

describe("continuous path rendering", () => {
  it("chains consecutive passes into one connected path with no gaps", () => {
    const events = [
      pass("a", [20, 50], [34, 45]),
      pass("b", [36, 44], [52, 40]),
      pass("c", [53, 41], [70, 35]),
    ];
    const path = buildSequencePath({ events, mirrored: false });

    expect(path.gapCount).toBe(0);
    expect(path.segments.every((s) => s.kind !== "gap")).toBe(true);
    // Every segment starts exactly where the previous one ended: one polyline.
    for (let i = 1; i < path.segments.length; i++) {
      expect(path.segments[i]!.from).toEqual(path.segments[i - 1]!.to);
    }
  });

  it("draws sparse direction arrows, not one per event", () => {
    const events = Array.from({ length: 9 }, (_, i) =>
      pass(`p${i}`, [10 + i * 8, 50], [16 + i * 8, 50]),
    );
    const path = buildSequencePath({ events, mirrored: false, arrowEvery: ARROW_EVERY });
    const arrows = path.segments.filter((s) => s.arrow).length;
    expect(arrows).toBeGreaterThan(0);
    expect(arrows).toBeLessThan(path.segments.length / 2);
  });
});

describe("numbered markers", () => {
  it("numbers one marker per positioned event, in order", () => {
    const path = buildSequencePath({
      events: [pass("a", [10, 50], [20, 50]), pass("b", [21, 50], [40, 50])],
      mirrored: false,
    });
    const orders = [...new Set(path.nodes.map((n) => n.order))];
    expect(orders).toEqual([1, 2]);
    expect(path.nodes[0]!.eventId).toBe("a");
  });

  it("keeps the event id on every node so a marker click can open that event", () => {
    const path = buildSequencePath({
      events: [pass("a", [10, 50], [20, 50]), { id: "shot", event_type: "shot", x_start: 88, y_start: 50 }],
      mirrored: false,
    });
    expect(path.nodes.map((n) => n.eventId)).toContain("shot");
    expect(path.nodes.every((n) => n.eventId.length > 0)).toBe(true);
  });
});

describe("emphasis", () => {
  it("marks start, final-third entry, box entry, shot and terminal action", () => {
    const events: PathEvent[] = [
      pass("a", [20, 50], [50, 50]),
      pass("b", [50, 50], [70, 50]),
      pass("c", [70, 50], [88, 45]),
      { id: "s", event_type: "shot", outcome: "on_target", x_start: 88, y_start: 45 },
    ];
    const path = buildSequencePath({ events, mirrored: false });
    const all = path.nodes.flatMap((n) => n.emphasis);
    expect(all).toContain("sequence_start");
    expect(all).toContain("final_third_entry");
    expect(all).toContain("box_entry");
    expect(all).toContain("shot");
    expect(path.nodes[path.nodes.length - 1]!.emphasis).toContain("terminal");
  });

  it("marks a goal distinctly from a shot", () => {
    const path = buildSequencePath({
      events: [pass("a", [70, 50], [90, 50]), { id: "g", event_type: "goal", x_start: 92, y_start: 50 }],
      mirrored: false,
    });
    expect(path.nodes.flatMap((n) => n.emphasis)).toContain("goal");
  });

  it("uses the shared geometry for final third and box", () => {
    expect(inFinalThird({ x: 70, y: 50 })).toBe(true);
    expect(inFinalThird({ x: 60, y: 50 })).toBe(false);
    expect(inBox({ x: 90, y: 50 })).toBe(true);
    expect(inBox({ x: 90, y: 5 })).toBe(false);
  });
});

describe("large spatial gaps", () => {
  it("reports a distant handover as a tagged gap instead of a path", () => {
    const path = buildSequencePath({
      events: [pass("a", [10, 20], [20, 20]), pass("b", [80, 80], [90, 80])],
      mirrored: false,
      joinTolerance: PATH_JOIN_TOLERANCE,
    });
    const gaps = path.segments.filter((s) => s.kind === "gap");
    expect(gaps).toHaveLength(1);
    expect(path.gapCount).toBe(1);
    expect(gaps[0]!.distance).toBeGreaterThan(PATH_JOIN_TOLERANCE);
  });

  it("joins a small handover inside the tolerance", () => {
    const path = buildSequencePath({
      events: [pass("a", [10, 50], [20, 50]), pass("b", [26, 52], [40, 50])],
      mirrored: false,
    });
    expect(path.gapCount).toBe(0);
    expect(path.segments.some((s) => s.kind === "join")).toBe(true);
  });
});

describe("no fabricated coordinates", () => {
  it("skips events without any coordinate and counts them honestly", () => {
    const path = buildSequencePath({
      events: [
        pass("a", [10, 50], [20, 50]),
        { id: "no-coords", event_type: "duel" },
        pass("b", [22, 50], [40, 50]),
      ],
      mirrored: false,
    });
    expect(path.eventsWithoutPosition).toBe(1);
    expect(path.eventsWithPosition).toBe(2);
    expect(path.nodes.some((n) => n.eventId === "no-coords")).toBe(false);
  });

  it("uses only the stored position when an action has no end point", () => {
    const path = buildSequencePath({
      events: [{ id: "t", event_type: "tackle", x_start: 30, y_start: 60 }],
      mirrored: false,
    });
    expect(path.nodes).toHaveLength(1);
    expect(path.nodes[0]!.p).toEqual({ x: 30, y: 60 });
  });

  it("mirrors only the landscape length axis without altering stored values", () => {
    const events = [pass("a", [30, 40], [50, 40])];
    const path = buildSequencePath({ events, mirrored: true });
    expect(path.nodes[0]!.p).toEqual({ x: 70, y: 40 });
    expect(events[0]!.x_start).toBe(30);
  });

  it("keeps a three-action guided chain continuous after leftward display projection", () => {
    const path = buildSequencePath({
      events: [
        pass("one", [13.7, 68], [20.4, 95.1]),
        pass("two", [20.4, 95.1], [41.1, 69.3]),
        { ...pass("three", [41.1, 69.3], [80.4, 15.5]), event_type: "cross", outcome: "unsuccessful" },
      ],
      mirrored: true,
    });

    expect(path.gapCount).toBe(0);
    expect([...new Set(path.nodes.map((node) => node.order))]).toEqual([1, 2, 3]);
    expect(path.nodes[0]!.p).toEqual({ x: 86.3, y: 68 });
  });
});

describe("order confidence", () => {
  it("reports video order when every event carries a video timestamp", () => {
    expect(
      resolveOrderConfidence([
        pass("a", [10, 10], [20, 20], { video_start_ms: 1000 }),
        pass("b", [20, 20], [30, 30], { video_start_ms: 4000 }),
      ]),
    ).toBe("video");
  });

  it("reports clock order when the tagged clock separates the events", () => {
    expect(
      resolveOrderConfidence([
        pass("a", [10, 10], [20, 20], { minute: 10, second: 1 }),
        pass("b", [20, 20], [30, 30], { minute: 10, second: 6 }),
      ]),
    ).toBe("clock");
  });

  it("reports coarse clock when the clock only partly separates them", () => {
    expect(
      resolveOrderConfidence([
        pass("a", [10, 10], [20, 20], { minute: 10, second: 0 }),
        pass("b", [20, 20], [30, 30], { minute: 10, second: 0 }),
        pass("c", [30, 30], [40, 40], { minute: 10, second: 0 }),
        pass("d", [40, 40], [50, 50], { minute: 11, second: 0 }),
      ]),
    ).toBe("coarse_clock");
  });

  it("reports tag order when every event shares one clock value", () => {
    expect(
      resolveOrderConfidence([
        pass("a", [10, 10], [20, 20], { minute: 45, second: 0 }),
        pass("b", [20, 20], [30, 30], { minute: 45, second: 0 }),
      ]),
    ).toBe("tag_order");
  });
});
