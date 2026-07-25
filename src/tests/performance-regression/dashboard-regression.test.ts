import { describe, it, expect } from "vitest";
import { DATASETS, fixtureFor } from "./regression-helpers";
import { thresholdsFor } from "./performance-thresholds";
import { benchmarkDashboard } from "../performance/dashboard-benchmark";

describe("performance-regression: dashboard", () => {
  for (const dataset of DATASETS) {
    it(`${dataset}: dashboard generation stays under threshold`, () => {
      const t = thresholdsFor(dataset);
      const r = benchmarkDashboard(fixtureFor(dataset));
      expect(r.timing.totalMs).toBeLessThanOrEqual(t.dashboard.maxMs);
    });
  }
});
