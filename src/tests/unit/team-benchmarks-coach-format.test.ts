import { describe, expect, it } from "vitest";

import { coachNumber, coachText, placingText } from "@/components/team-benchmarks/format";
import type { BenchmarkValue } from "@/lib/team-benchmarks";

const value = (over: Partial<BenchmarkValue>): BenchmarkValue => ({
  value: null,
  percentile: null,
  raw: null,
  kind: "count",
  ...over,
});

describe("coach-facing benchmark formatting", () => {
  it("shows the real total for counting metrics, not the per-90 figure", () => {
    const goals = value({ kind: "count", raw: 4, value: 0.62 });
    expect(coachNumber(goals)).toBe(4);
    expect(coachText(goals)).toBe("4");
  });

  it("shows ratio metrics as a plain percentage", () => {
    expect(coachText(value({ kind: "percent", raw: 84.3 }))).toBe("84%");
  });

  it("reports untagged metrics honestly", () => {
    expect(coachNumber(value({ raw: null }))).toBeNull();
    expect(coachText(undefined)).toBe("Not recorded");
  });

  it("keeps fractional counting figures readable", () => {
    expect(coachText(value({ kind: "count", raw: 2.5 }))).toBe("2.5");
  });

  it("renders a coach-readable placing", () => {
    expect(placingText(1, 5)).toBe("1st of 5");
    expect(placingText(2, 5)).toBe("2nd of 5");
    expect(placingText(3, 5)).toBe("3rd of 5");
    expect(placingText(4, 5)).toBe("4th of 5");
    expect(placingText(1, 1)).toBeNull();
    expect(placingText(null, 5)).toBeNull();
  });
});
