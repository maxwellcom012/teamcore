// Intelligence Engine — unit tests.

import { describe, it, expect } from "vitest";
import {
  runIntelligence,
  runEngine as runIntelligenceOneShot,
} from "@/lib/intelligence/core/intelligence-engine";
import {
  getIntelligence,
  hasIntelligence,
  listIntelligence,
  registerIntelligence,
} from "@/lib/intelligence/core/intelligence-registry";
import { buildAnalyticsContext, runMetrics } from "@/lib/analytics/core/analytics-engine";
import { mediumMatchFixture } from "@/tests/fixtures";
import { buildMatchMetadata } from "@/tests/builders";
import { assertNonEmpty } from "@/tests/helpers";

describe("intelligence: registry loading", () => {
  it("loads built-in rules on engine import", () => {
    const rules = listIntelligence();
    assertNonEmpty(rules, "listIntelligence()");
  });

  it("supports lookup by id and throws on unknown", () => {
    const first = listIntelligence()[0]!;
    expect(hasIntelligence(first.id)).toBe(true);
    expect(getIntelligence(first.id).id).toBe(first.id);
    expect(() => getIntelligence("__missing__")).toThrow(/Unknown intelligence rule/);
  });

  it("blocks duplicate rule registration", () => {
    const rule = {
      id: "__test_dup_intel__",
      title: "Dup",
      evaluate: () => null,
    };
    registerIntelligence(rule);
    expect(() => registerIntelligence(rule)).toThrow(/already registered/);
  });
});

describe("intelligence: rule execution", () => {
  it("emits findings with the correct shape and confidence range", () => {
    const f = mediumMatchFixture();
    const analytics = buildAnalyticsContext({ events: f.events, orientation: f.orientation });
    const metrics = runMetrics(analytics);
    const result = runIntelligence({
      analytics,
      metrics,
      match: buildMatchMetadata(),
    });

    expect(result.evaluatedRules).toBe(listIntelligence().length);
    expect(result.emittedRules).toBeLessThanOrEqual(result.evaluatedRules);
    for (const f2 of result.findings) {
      expect(typeof f2.id).toBe("string");
      expect(typeof f2.title).toBe("string");
      expect(f2.confidence).toBeGreaterThanOrEqual(0);
      expect(f2.confidence).toBeLessThanOrEqual(100);
      expect(Array.isArray(f2.evidence)).toBe(true);
    }
  });

  it("does not crash when the metric list is empty (missing metrics)", () => {
    const f = mediumMatchFixture();
    const analytics = buildAnalyticsContext({ events: f.events, orientation: f.orientation });
    // Zero metrics — rules that require metrics must not blow up the engine.
    const result = runIntelligence({ analytics, metrics: [] });
    expect(Array.isArray(result.findings)).toBe(true);
    expect(result.evaluatedRules).toBe(listIntelligence().length);
  });

  it("runs the one-shot pipeline convenience method", () => {
    const f = mediumMatchFixture();
    const result = runIntelligenceOneShot({
      events: f.events,
      orientation: f.orientation,
    });
    expect(Array.isArray(result.findings)).toBe(true);
  });
});
