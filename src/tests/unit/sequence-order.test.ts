// Phase 7.6 — video-first ordering and order confidence.
//
// The engine must order events by video_start_ms → clock_ms → minute/second →
// tagged_at → created_at → id, report which signal carried the order, and
// never claim tagging order is match time.

import { describe, expect, it } from "vitest";

import {
  orderSequenceEvents,
  orderSupportsTiming,
  reconstructSequences,
  resolveSequenceOrder,
  type SequenceInputEvent,
} from "@/lib/sequences";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";

const ORIENTATION: PeriodOrientationConfig = { firstHalf: "btt", secondHalf: "ttb" };

function ev(id: string, p: Partial<SequenceInputEvent> = {}): SequenceInputEvent {
  return {
    id,
    match_id: "m1",
    period: "first_half",
    minute: 10,
    second: 0,
    event_type: "pass",
    outcome: "successful",
    player_id: "p1",
    side: "own",
    x_start: 30,
    y_start: 50,
    x_end: 45,
    y_end: 50,
    ...p,
  };
}

const ids = (events: readonly SequenceInputEvent[]) => events.map((e) => e.id);

describe("authoritative ordering", () => {
  it("orders by video timestamp before anything else", () => {
    const events = [
      ev("late", { video_start_ms: 9000, minute: 10, second: 1, created_at: "2026-01-01T00:00:00Z" }),
      ev("early", { video_start_ms: 1000, minute: 10, second: 9, created_at: "2026-01-01T00:01:00Z" }),
    ];
    expect(ids(orderSequenceEvents(events))).toEqual(["early", "late"]);
  });

  it("falls back to clock_ms when video timing is absent", () => {
    const events = [
      ev("b", { clock_ms: 620_000, second: 0 }),
      ev("a", { clock_ms: 601_000, second: 0 }),
    ];
    expect(ids(orderSequenceEvents(events))).toEqual(["a", "b"]);
  });

  it("falls back to minute/second, then tagged_at, then created_at, then id", () => {
    const events = [
      ev("d", { minute: 11, second: 0 }),
      ev("c", { minute: 10, second: 30 }),
      ev("b", { minute: 10, second: 5, tagged_at: "2026-01-01T00:00:20Z" }),
      ev("a", { minute: 10, second: 5, tagged_at: "2026-01-01T00:00:10Z" }),
    ];
    expect(ids(orderSequenceEvents(events))).toEqual(["a", "b", "c", "d"]);

    const sameClock = [
      ev("z", { created_at: "2026-01-01T00:00:05Z" }),
      ev("y", { created_at: "2026-01-01T00:00:01Z" }),
    ];
    expect(ids(orderSequenceEvents(sameClock))).toEqual(["y", "z"]);

    const identical = [ev("bbb"), ev("aaa")];
    expect(ids(orderSequenceEvents(identical))).toEqual(["aaa", "bbb"]);
  });

  it("never mixes time bases: a stronger signal is only used when both events carry it", () => {
    const events = [
      ev("clockLater", { minute: 12, second: 0 }),
      ev("videoOnly", { video_start_ms: 500, minute: 10, second: 0 }),
    ];
    expect(ids(orderSequenceEvents(events))).toEqual(["videoOnly", "clockLater"]);
  });

  it("keeps periods separated regardless of timestamps", () => {
    const events = [
      ev("second", { period: "second_half", minute: 46, video_start_ms: 10 }),
      ev("first", { period: "first_half", minute: 10, video_start_ms: 9_999_999 }),
    ];
    expect(ids(orderSequenceEvents(events))).toEqual(["first", "second"]);
  });

  it("is deterministic across input permutations", () => {
    const base = [
      ev("a", { minute: 10, second: 1 }),
      ev("b", { minute: 10, second: 2 }),
      ev("c", { minute: 10, second: 2, tagged_at: "2026-01-01T00:00:09Z" }),
    ];
    const forward = ids(orderSequenceEvents(base));
    const reversed = ids(orderSequenceEvents([...base].reverse()));
    expect(reversed).toEqual(forward);
  });
});

describe("order confidence", () => {
  it("reports video when every event carries distinct video timing", () => {
    const r = resolveSequenceOrder([
      ev("a", { video_start_ms: 1000 }),
      ev("b", { video_start_ms: 3000 }),
    ]);
    expect(r.confidence).toBe("video");
    expect(r.videoTimingIncomplete).toBe(false);
    expect(orderSupportsTiming(r.confidence)).toBe(true);
  });

  it("reports clock when the tagged clock separates the events", () => {
    const r = resolveSequenceOrder([
      ev("a", { second: 1 }),
      ev("b", { second: 4 }),
      ev("c", { second: 9 }),
    ]);
    expect(r.confidence).toBe("clock");
  });

  it("reports clock_coarse when many events share the same clock slot", () => {
    const r = resolveSequenceOrder([
      ev("a", { second: 0 }),
      ev("b", { second: 0 }),
      ev("c", { second: 0 }),
      ev("d", { second: 5 }),
    ]);
    expect(r.confidence).toBe("clock_coarse");
    expect(r.largestSharedSlot).toBe(3);
    expect(r.warnings.some((w) => w.includes("share the same tagged clock"))).toBe(true);
    expect(orderSupportsTiming(r.confidence)).toBe(false);
  });

  it("falls back to tag_order and says so when no clock difference exists", () => {
    const r = resolveSequenceOrder([ev("a"), ev("b"), ev("c")]);
    expect(r.confidence).toBe("tag_order");
    expect(r.warnings.some((w) => w.includes("tagging order"))).toBe(true);
  });

  it("flags incomplete video timing without downgrading to a fake signal", () => {
    const r = resolveSequenceOrder([
      ev("a", { video_start_ms: 1000, second: 1 }),
      ev("b", { second: 4 }),
    ]);
    expect(r.videoTimingIncomplete).toBe(true);
    expect(r.confidence).toBe("clock");
    expect(r.warnings.some((w) => w.includes("Video timing is incomplete"))).toBe(true);
  });

  it("flags a suspicious timing boundary inside one sequence", () => {
    const r = resolveSequenceOrder([ev("a", { minute: 10 }), ev("b", { minute: 20 })]);
    expect(r.suspiciousTimingBoundary).toBe(true);
    expect(r.warnings.some((w) => w.includes("jumps unusually"))).toBe(true);
  });
});

describe("reconstruction integration", () => {
  const run = (events: SequenceInputEvent[]) =>
    reconstructSequences({ events, orientation: ORIENTATION }).sequences;

  it("attaches an order report to every sequence and keeps low-confidence ones", () => {
    const sequences = run([
      ev("s", { event_type: "turnover_won", outcome: "neutral", x_start: 20 }),
      ev("p1"),
      ev("p2"),
      ev("t", { event_type: "turnover_lost", outcome: "neutral" }),
    ]);
    expect(sequences).toHaveLength(1);
    expect(sequences[0]!.order.confidence).toBe("tag_order");
    expect(sequences[0]!.event_count).toBe(4);
  });

  it("withholds duration and fast-attack verdicts when the order is not trustworthy", () => {
    const sequences = run([
      ev("s", { event_type: "turnover_won", outcome: "neutral", x_start: 20 }),
      ev("p1"),
      ev("t", { event_type: "shot", outcome: "on_target", x_start: 85, x_end: 100 }),
    ]);
    const s = sequences[0]!;
    expect(s.metrics.timingReliable).toBe(false);
    expect(s.metrics.durationSeconds).toBeNull();
    expect(s.fast_attack).toBeNull();
  });

  it("keeps timing available when video ordering is reliable", () => {
    const sequences = run([
      ev("s", {
        event_type: "turnover_won",
        outcome: "neutral",
        x_start: 20,
        second: 1,
        video_start_ms: 1000,
      }),
      ev("p1", { second: 4, video_start_ms: 4000 }),
      ev("t", {
        event_type: "shot",
        outcome: "on_target",
        x_start: 85,
        x_end: 100,
        second: 8,
        video_start_ms: 8000,
      }),
    ]);
    const s = sequences[0]!;
    expect(s.order.confidence).toBe("video");
    expect(s.metrics.timingReliable).toBe(true);
    expect(s.metrics.durationSeconds).toBe(7);
  });
});
