// Analytics Engine — unit tests.
//
// Registry loading, metric execution, category filtering, metric lookup,
// duplicate registration protection.

import { describe, it, expect } from "vitest";
import {
  buildAnalyticsContext,
  runMetric,
  runMetrics,
} from "@/lib/analytics/core/analytics-engine";
import {
  getMetric,
  hasMetric,
  listMetrics,
  listMetricsByCategory,
  registerMetric,
} from "@/lib/analytics/core/metric-registry";
import type { MetricDefinition } from "@/lib/analytics/core/metric-types";
import { smallMatchFixture, mediumMatchFixture } from "@/tests/fixtures";
import { assertNonEmpty } from "@/tests/helpers";

describe("analytics: registry loading", () => {
  it("loads built-in metrics on engine import", () => {
    const all = listMetrics();
    assertNonEmpty(all, "listMetrics()");
    expect(all.length).toBeGreaterThan(50);
  });

  it("supports lookup by id", () => {
    const all = listMetrics();
    const first = all[0]!;
    expect(hasMetric(first.id)).toBe(true);
    expect(getMetric(first.id).id).toBe(first.id);
  });

  it("throws on unknown metric id", () => {
    expect(() => getMetric("__does_not_exist__")).toThrow(/Unknown metric/);
  });
});

describe("analytics: category filtering", () => {
  it("returns only metrics with matching category", () => {
    const passing = listMetricsByCategory("passing");
    assertNonEmpty(passing, "passing metrics");
    expect(passing.every((m) => m.category === "passing")).toBe(true);
  });

  it("returns empty array for unknown category", () => {
    expect(listMetricsByCategory("__none__")).toEqual([]);
  });
});

describe("analytics: duplicate registration protection", () => {
  it("throws when the same metric id is registered twice", () => {
    const def: MetricDefinition = {
      id: "__test_dup_metric__",
      label: "Dup",
      category: "other",
      compute: () => ({
        metricId: "__test_dup_metric__",
        label: "Dup",
        category: "other",
        total: 0,
      }),
    };
    registerMetric(def);
    expect(() => registerMetric(def)).toThrow(/already registered/);
  });
});

describe("analytics: metric execution", () => {
  it("runs a single metric via runMetric", () => {
    const f = smallMatchFixture();
    const ctx = buildAnalyticsContext({ events: f.events, orientation: f.orientation });
    const first = listMetrics()[0]!;
    const res = runMetric(first.id, ctx);
    expect(res.metricId).toBe(first.id);
    expect(typeof res.total).toBe("number");
  });

  it("runs a chosen subset of metrics", () => {
    const f = smallMatchFixture();
    const ctx = buildAnalyticsContext({ events: f.events, orientation: f.orientation });
    const ids = listMetrics()
      .slice(0, 3)
      .map((m) => m.id);
    const results = runMetrics(ctx, ids);
    expect(results.map((r) => r.metricId)).toEqual(ids);
  });

  it("runs every registered metric when no subset is given", () => {
    const f = mediumMatchFixture();
    const ctx = buildAnalyticsContext({ events: f.events, orientation: f.orientation });
    const results = runMetrics(ctx);
    expect(results.length).toBe(listMetrics().length);
    expect(results.every((r) => typeof r.metricId === "string")).toBe(true);
  });
});
