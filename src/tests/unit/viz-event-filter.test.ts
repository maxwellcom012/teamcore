// Phase 3 — per-visualization event chips are pure presentation narrowing.

import { describe, expect, it } from "vitest";
import {
  EMPTY_VIZ_EVENT_FILTER,
  matchesVizEventFilter,
} from "@/components/matches/maps/center/viz-event-filters";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const ev = (over: Partial<OverlayEvent>): OverlayEvent => ({
  id: over.id ?? "e1",
  event_type: over.event_type ?? "pass",
  outcome: over.outcome ?? "successful",
  minute: 10,
  second: 0,
  player_id: null,
  related_player_id: null,
  possession_id: null,
  ...over,
});

describe("matchesVizEventFilter", () => {
  it("passes everything with the empty filter", () => {
    expect(matchesVizEventFilter(ev({}), EMPTY_VIZ_EVENT_FILTER)).toBe(true);
  });

  it("splits successful and unsuccessful outcomes", () => {
    const ok = ev({ outcome: "successful" });
    const bad = ev({ outcome: "unsuccessful" });
    expect(matchesVizEventFilter(ok, { outcome: "successful", eventType: "all" })).toBe(true);
    expect(matchesVizEventFilter(ok, { outcome: "unsuccessful", eventType: "all" })).toBe(false);
    expect(matchesVizEventFilter(bad, { outcome: "unsuccessful", eventType: "all" })).toBe(true);
  });

  it("treats shot goal/on target as successful", () => {
    expect(
      matchesVizEventFilter(ev({ event_type: "shot", outcome: "goal" }), {
        outcome: "successful",
        eventType: "all",
      }),
    ).toBe(true);
  });

  it("matches an exact stored outcome value", () => {
    expect(
      matchesVizEventFilter(ev({ outcome: "blocked" }), { outcome: "blocked", eventType: "all" }),
    ).toBe(true);
    expect(
      matchesVizEventFilter(ev({ outcome: "goal" }), { outcome: "blocked", eventType: "all" }),
    ).toBe(false);
  });

  it("narrows by event type", () => {
    expect(
      matchesVizEventFilter(ev({ event_type: "cross" }), { outcome: "all", eventType: "cross" }),
    ).toBe(true);
    expect(
      matchesVizEventFilter(ev({ event_type: "pass" }), { outcome: "all", eventType: "cross" }),
    ).toBe(false);
  });
});
