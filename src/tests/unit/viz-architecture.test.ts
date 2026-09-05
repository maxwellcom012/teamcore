// Phase 1 — Match Visualization foundation. Covers the three new shared
// pieces: per-map narrowing, the metric spec registry and dev validation.

import { describe, expect, it } from "vitest";
import { selectMapEvents, countEventsByMap } from "@/components/matches/maps/map-engine/select-map-events";
import { vizSpec, resetVizSpecCache } from "@/components/matches/maps/map-engine/viz-spec";
import { validateVisualization } from "@/components/matches/maps/map-engine/viz-validate";
import type { MapDefinition } from "@/components/matches/maps/map-engine/map-types";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const ev = (over: Partial<OverlayEvent> & { id: string }): OverlayEvent =>
  ({
    event_type: "pass",
    outcome: "successful",
    minute: 10,
    second: 0,
    period: "first_half",
    x_start: 50,
    y_start: 50,
    x_end: 60,
    y_end: 40,
    ...over,
  }) as OverlayEvent;

const def = (over: Partial<MapDefinition> = {}): MapDefinition =>
  ({
    id: "test-map",
    title: "Test",
    category: "passing",
    eventTypes: ["pass", "cross"],
    render: (() => null) as unknown as MapDefinition["render"],
    ...over,
  }) as MapDefinition;

describe("selectMapEvents", () => {
  const events = [
    ev({ id: "a", event_type: "pass" }),
    ev({ id: "b", event_type: "cross" }),
    ev({ id: "c", event_type: "shot" }),
  ];

  it("applies the declared event-type allow-list", () => {
    expect(selectMapEvents(events, def()).map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("applies the map filter and the extra predicate", () => {
    const d = def({ filter: (e) => e.event_type === "pass" });
    expect(selectMapEvents(events, d).map((e) => e.id)).toEqual(["a"]);
    expect(selectMapEvents(events, def(), (e) => e.id === "b").map((e) => e.id)).toEqual(["b"]);
  });

  it("never mutates the input and never duplicates events", () => {
    const out = selectMapEvents(events, def());
    expect(events).toHaveLength(3);
    expect(new Set(out.map((e) => e.id)).size).toBe(out.length);
  });

  it("counts every map from one shared scope", () => {
    const counts = countEventsByMap(events, [def(), def({ id: "shots", eventTypes: ["shot"] })]);
    expect(counts.get("test-map")).toBe(2);
    expect(counts.get("shots")).toBe(1);
  });
});

describe("viz spec registry", () => {
  it("derives a spec for an undeclared map", () => {
    resetVizSpecCache();
    const spec = vizSpec(def({ id: "derived-map" }));
    expect(spec.eventTypes).toEqual(["pass", "cross"]);
    expect(spec.metricKind).toBe("count");
    expect(spec.scope).toBe("own");
    expect(spec.families.length).toBeGreaterThan(0);
  });

  it("lets a plugin declare its own spec", () => {
    resetVizSpecCache();
    const spec = vizSpec(
      def({ id: "declared-map", spec: { metricKind: "percentage", spatial: "both" } }),
    );
    expect(spec.metricKind).toBe("percentage");
    expect(spec.spatial).toBe("both");
  });

  it("uses the central override table for known maps", () => {
    resetVizSpecCache();
    const spec = vizSpec(def({ id: "shot-map", eventTypes: ["shot", "goal"] }));
    expect(spec.outcome).toBe("shot");
  });
});

describe("visualization validation", () => {
  it("passes clean data", () => {
    resetVizSpecCache();
    expect(validateVisualization(def({ id: "clean" }), [ev({ id: "a" })])).toEqual([]);
  });

  it("flags non-finite and out-of-range coordinates", () => {
    resetVizSpecCache();
    const issues = validateVisualization(def({ id: "bad-coords" }), [
      ev({ id: "a", x_start: Number.NaN }),
      ev({ id: "b", y_start: 480 }),
    ]);
    const codes = issues.map((i) => i.code);
    expect(codes).toContain("not_finite");
    expect(codes).toContain("coord_out_of_range");
  });

  it("flags duplicates, undeclared types and out-of-scope events", () => {
    resetVizSpecCache();
    const d = def({ id: "scope-check" });
    const issues = validateVisualization(
      d,
      [ev({ id: "a" }), ev({ id: "a" }), ev({ id: "z", event_type: "shot" })],
      { byId: new Map([["a", ev({ id: "a" })]]), allowedPeriods: ["first_half"] },
    );
    const codes = issues.map((i) => i.code);
    expect(codes).toContain("duplicate_event");
    expect(codes).toContain("type_not_declared");
    expect(codes).toContain("outside_scope");
  });

  it("flags events from a period excluded by the filters", () => {
    resetVizSpecCache();
    const issues = validateVisualization(
      def({ id: "period-check" }),
      [ev({ id: "a", period: "second_half" })],
      { byId: new Map([["a", ev({ id: "a" })]]), allowedPeriods: ["first_half"] },
    );
    expect(issues.map((i) => i.code)).toContain("wrong_period");
  });

  it("flags missing geometry a visualization needs", () => {
    resetVizSpecCache();
    const issues = validateVisualization(
      def({ id: "arrow-map", spec: { spatial: "both" } }),
      [ev({ id: "a", x_end: null, y_end: null })],
    );
    expect(issues.map((i) => i.code)).toContain("missing_geometry");
  });
});
