// Football Context — unit tests.
//
// Covers: coordinate/orientation normalization, event context derivation,
// event indexing, and possession context aggregation.

import { describe, it, expect } from "vitest";
import {
  buildEventContext,
  buildEventContextsFromPeriods,
  buildPossessionContexts,
  indexContexts,
  toContextEvent,
} from "@/lib/football-context";
import { segmentsFromPeriods } from "@/lib/pitch-orientation";
import { buildRawEvent } from "@/tests/builders";
import { DEFAULT_ORIENTATION, smallMatchFixture } from "@/tests/fixtures";

describe("football-context: orientation normalization", () => {
  it("keeps coordinates as-is when attacking direction is btt", () => {
    const orientation = segmentsFromPeriods({ firstHalf: "btt", secondHalf: "ttb" });
    const raw = buildRawEvent({
      id: "e_btt",
      period: "first_half",
      x_start: 30,
      y_start: 40,
      x_end: 30,
      y_end: 60,
    });
    const ctx = buildEventContext(toContextEvent(raw), orientation);
    expect(ctx.start).toEqual({ x: 30, y: 40 });
    expect(ctx.end).toEqual({ x: 30, y: 60 });
    expect(ctx.attackingDirection).toBe("btt");
  });

  it("mirrors coordinates when attacking direction is ttb", () => {
    const orientation = segmentsFromPeriods({ firstHalf: "btt", secondHalf: "ttb" });
    const raw = buildRawEvent({
      id: "e_ttb",
      period: "second_half",
      x_start: 30,
      y_start: 40,
      x_end: 30,
      y_end: 60,
    });
    const ctx = buildEventContext(toContextEvent(raw), orientation);
    // 100 - x, 100 - y
    expect(ctx.start).toEqual({ x: 70, y: 60 });
    expect(ctx.end).toEqual({ x: 70, y: 40 });
    expect(ctx.attackingDirection).toBe("ttb");
  });
});

describe("football-context: event contexts", () => {
  const orientation = segmentsFromPeriods(DEFAULT_ORIENTATION);

  it("classifies forward, progressive actions", () => {
    const raw = buildRawEvent({
      id: "fwd",
      x_start: 50,
      y_start: 20,
      x_end: 50,
      y_end: 70,
    });
    const ctx = buildEventContext(toContextEvent(raw), orientation);
    expect(ctx.playDirection).toBe("forward");
    expect(ctx.isProgressive).toBe(true);
    expect(ctx.distanceGain).toBeGreaterThan(0);
  });

  it("returns null coordinates when raw event lacks positions", () => {
    const raw = buildRawEvent({
      id: "no_coords",
      x_start: null,
      y_start: null,
      x_end: null,
      y_end: null,
    });
    const ctx = buildEventContext(toContextEvent(raw), orientation);
    expect(ctx.start).toBeNull();
    expect(ctx.end).toBeNull();
    expect(ctx.playDirection).toBeNull();
    expect(ctx.isProgressive).toBe(false);
  });

  it("builds contexts from periods for a fixture", () => {
    const f = smallMatchFixture();
    const ctxs = buildEventContextsFromPeriods(f.events, f.orientation);
    expect(ctxs).toHaveLength(f.events.length);
    expect(ctxs.every((c) => c.eventId)).toBe(true);
  });
});

describe("football-context: event indexing", () => {
  const orientation = segmentsFromPeriods(DEFAULT_ORIENTATION);

  it("indexes by event id and possession", () => {
    const events = [
      buildRawEvent({ id: "a", possession_id: "p1" }),
      buildRawEvent({ id: "b", possession_id: "p1" }),
      buildRawEvent({ id: "c", possession_id: "p2" }),
    ];
    const contextEvents = events.map(toContextEvent);
    const contexts = contextEvents.map((e) => buildEventContext(e, orientation));
    const idx = indexContexts(contexts, contextEvents);

    expect(idx.byEventId.size).toBe(3);
    expect(idx.byEventId.get("a")?.eventId).toBe("a");
    expect(idx.byPossession.get("p1")).toHaveLength(2);
    expect(idx.byPossession.get("p2")).toHaveLength(1);
    expect(idx.all).toHaveLength(3);
  });
});

describe("football-context: possessions", () => {
  const orientation = segmentsFromPeriods(DEFAULT_ORIENTATION);

  it("aggregates possession stats from event contexts", () => {
    const events = [
      buildRawEvent({
        id: "p_a",
        possession_id: "p1",
        event_type: "pass",
        x_start: 40,
        y_start: 20,
        x_end: 40,
        y_end: 55,
      }),
      buildRawEvent({
        id: "p_b",
        possession_id: "p1",
        event_type: "pass",
        x_start: 40,
        y_start: 55,
        x_end: 55,
        y_end: 90,
      }),
    ];
    const contextEvents = events.map(toContextEvent);
    const contexts = contextEvents.map((e) => buildEventContext(e, orientation));
    const idx = indexContexts(contexts, contextEvents);
    const eventsByPoss = new Map<string, typeof contextEvents>([["p1", contextEvents]]);
    const possessions = buildPossessionContexts(idx.byPossession, eventsByPoss);

    expect(possessions).toHaveLength(1);
    const p = possessions[0]!;
    expect(p.possessionId).toBe("p1");
    expect(p.eventCount).toBe(2);
    expect(p.passCount).toBe(2);
    expect(p.forwardEvents).toBe(2);
    expect(p.reachedFinalThird).toBe(true);
    expect(p.totalDistanceGain).toBeGreaterThan(0);
  });
});
