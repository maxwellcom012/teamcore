import { describe, expect, it } from "vitest";
import { cohortPercentile } from "@/lib/team-benchmarks";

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