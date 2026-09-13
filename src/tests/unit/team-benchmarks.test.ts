import { describe, expect, it } from "vitest";
import { BENCHMARK_GROUPS, cohortPercentile, percentileBand } from "@/lib/team-benchmarks";

describe("team benchmark percentile ranks", () => {
  it("uses cohort rank rather than min-max distance", () => {
    expect(cohortPercentile(20, [10, 20, 30, 100])).toBe(37.5);
  });

  it("gives tied players the same midpoint rank", () => {
    expect(cohortPercentile(20, [10, 20, 20, 30])).toBe(50);
  });

  it("inverts metrics where lower is better", () => {
    expect(cohortPercentile(10, [10, 20, 30], true)).toBeCloseTo(83.3, 1);
  });

  it("withholds ranks for cohorts smaller than three", () => {
    expect(cohortPercentile(10, [10, 20])).toBeNull();
  });
});

describe("percentile bands", () => {
  it("maps each range onto a readable label", () => {
    expect(percentileBand(95)?.label).toBe("Elite");
    expect(percentileBand(80)?.label).toBe("Elite");
    expect(percentileBand(65)?.label).toBe("Above average");
    expect(percentileBand(50)?.label).toBe("Average");
    expect(percentileBand(25)?.label).toBe("Below average");
    expect(percentileBand(4)?.label).toBe("Low");
    expect(percentileBand(0)?.label).toBe("Low");
  });

  it("returns nothing for unranked metrics", () => {
    expect(percentileBand(null)).toBeNull();
    expect(percentileBand(undefined)).toBeNull();
    expect(percentileBand(Number.NaN)).toBeNull();
  });
});

describe("benchmark groups", () => {
  it("keeps every metric labelled and sectioned for the radar colouring", () => {
    for (const group of BENCHMARK_GROUPS) {
      expect(group.metrics.length).toBeGreaterThanOrEqual(5);
      for (const metric of group.metrics) {
        expect(metric.label.length).toBeGreaterThan(0);
        expect(metric.section).toBeTruthy();
      }
    }
  });
});
