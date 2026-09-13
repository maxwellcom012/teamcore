import { describe, expect, it } from "vitest";

import {
  aggregateWindow,
  buildDevelopmentRows,
  metricDistribution,
  metricRank,
  quantile,
  sampleValue,
  type BenchmarkPlayer,
} from "@/lib/team-benchmarks";

const value = (v: number, percentile: number | null, kind: "count" | "percent" = "count") => ({
  value: v,
  raw: v,
  percentile,
  kind,
});

const player = (id: string, minutes: number, v: number, percentile: number | null): BenchmarkPlayer => ({
  id,
  name: id,
  position: null,
  minutes,
  metrics: { tackles: value(v, percentile) },
});

describe("descriptive statistics", () => {
  it("interpolates quantiles", () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([1, 2, 3, 4], 0.25)).toBeCloseTo(1.75);
    expect(quantile([], 0.5)).toBeNull();
  });

  it("summarises a metric across the group", () => {
    const rows = [player("a", 200, 1, 10), player("b", 200, 3, 50), player("c", 200, 5, 90)];
    const stats = metricDistribution(rows, "tackles");
    expect(stats.count).toBe(3);
    expect(stats.min).toBe(1);
    expect(stats.max).toBe(5);
    expect(stats.median).toBe(3);
  });

  it("ranks by percentile, best first", () => {
    const rows = [player("a", 200, 1, 10), player("b", 200, 5, 90)];
    expect(metricRank(rows, "tackles", "b")).toBe(1);
    expect(metricRank(rows, "tackles", "a")).toBe(2);
    expect(metricRank(rows, "tackles", "missing")).toBeNull();
  });
});

describe("development aggregation", () => {
  it("converts counting samples to per 90", () => {
    expect(sampleValue({ matchId: "m", minutes: 45, raw: 2 }, "count")).toBe(4);
    expect(sampleValue({ matchId: "m", minutes: 45, raw: 0.6 }, "percent")).toBe(0.6);
    expect(sampleValue({ matchId: "m", minutes: 0, raw: 2 }, "count")).toBeNull();
  });

  it("weights counting aggregates by minutes, not by match", () => {
    const samples = [
      { matchId: "a", minutes: 90, raw: 1 },
      { matchId: "b", minutes: 10, raw: 1 },
    ];
    // 2 events over 100 minutes = 1.8 per 90, not the mean of 1 and 9.
    expect(aggregateWindow(samples, "count")).toBeCloseTo(1.8);
  });

  it("weights ratio aggregates by minutes", () => {
    const samples = [
      { matchId: "a", minutes: 90, raw: 90 },
      { matchId: "b", minutes: 10, raw: 50 },
    ];
    expect(aggregateWindow(samples, "percent")).toBeCloseTo(86);
  });

  it("flags players without enough minutes in both windows", () => {
    const rows = buildDevelopmentRows(
      [
        {
          id: "improving",
          name: "Improving",
          samples: [
            { matchId: "1", minutes: 90, raw: 1 },
            { matchId: "2", minutes: 90, raw: 1 },
            { matchId: "3", minutes: 90, raw: 3 },
          ],
        },
        {
          id: "thin",
          name: "Thin",
          samples: [
            { matchId: "2", minutes: 10, raw: 1 },
            { matchId: "3", minutes: 90, raw: 2 },
          ],
        },
      ],
      "count",
      2,
      45,
    );
    const improving = rows.find((r) => r.id === "improving")!;
    expect(improving.insufficient).toBe(false);
    expect(improving.delta).toBeCloseTo(1);
    expect(rows.find((r) => r.id === "thin")!.insufficient).toBe(true);
  });

  it("sorts by change with unranked players last", () => {
    const rows = buildDevelopmentRows(
      [
        { id: "flat", name: "Flat", samples: [{ matchId: "1", minutes: 90, raw: 1 }, { matchId: "2", minutes: 90, raw: 1 }] },
        { id: "up", name: "Up", samples: [{ matchId: "1", minutes: 90, raw: 1 }, { matchId: "2", minutes: 90, raw: 4 }] },
        { id: "none", name: "None", samples: [{ matchId: "2", minutes: 90, raw: 2 }] },
      ],
      "count",
      1,
      45,
    );
    expect(rows.map((r) => r.id)).toEqual(["up", "flat", "none"]);
  });
});
