// Coach Insights Engine — unit tests.

import { describe, it, expect } from "vitest";
import {
  runCoachInsights,
} from "@/lib/coach-insights/core/insight-engine";
import {
  getInsight,
  hasInsight,
  listInsights,
  registerInsight,
} from "@/lib/coach-insights/core/insight-registry";
import { buildAnalyticsContext, runMetrics } from "@/lib/analytics/core/analytics-engine";
import { runIntelligence } from "@/lib/intelligence/core/intelligence-engine";
import { mediumMatchFixture } from "@/tests/fixtures";
import { assertNonEmpty } from "@/tests/helpers";

describe("coach-insights: registry", () => {
  it("loads built-in insight rules", () => {
    const rules = listInsights();
    assertNonEmpty(rules, "listInsights()");
    const first = rules[0]!;
    expect(hasInsight(first.id)).toBe(true);
    expect(getInsight(first.id).id).toBe(first.id);
  });

  it("throws on unknown insight and rejects duplicates", () => {
    expect(() => getInsight("__missing__")).toThrow(/Unknown coach insight/);
    const rule = { id: "__test_dup_insight__", title: "Dup", evaluate: () => null };
    registerInsight(rule);
    expect(() => registerInsight(rule)).toThrow(/already registered/);
  });
});

describe("coach-insights: generation", () => {
  it("emits insights whose supporting findings and metrics are ids", () => {
    const f = mediumMatchFixture();
    const analytics = buildAnalyticsContext({ events: f.events, orientation: f.orientation });
    const metrics = runMetrics(analytics);
    const intel = runIntelligence({ analytics, metrics });
    const result = runCoachInsights({
      findings: intel.findings,
      metrics,
    });

    expect(result.evaluatedRules).toBe(listInsights().length);
    for (const insight of result.insights) {
      expect(typeof insight.id).toBe("string");
      expect(typeof insight.title).toBe("string");
      expect(typeof insight.recommendation).toBe("string");
      expect(insight.confidence).toBeGreaterThanOrEqual(0);
      expect(insight.confidence).toBeLessThanOrEqual(100);
      expect(Array.isArray(insight.supportingFindings)).toBe(true);
      expect(Array.isArray(insight.supportingMetrics)).toBe(true);
      expect(insight.supportingFindings.every((s) => typeof s === "string")).toBe(true);
      expect(insight.supportingMetrics.every((s) => typeof s === "string")).toBe(true);
    }
  });

  it("does not crash when there are zero findings and metrics", () => {
    const result = runCoachInsights({ findings: [], metrics: [] });
    expect(Array.isArray(result.insights)).toBe(true);
  });
});
