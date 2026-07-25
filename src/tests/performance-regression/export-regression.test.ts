import { describe, it, expect } from "vitest";
import { DATASETS, fixtureFor } from "./regression-helpers";
import { thresholdsFor } from "./performance-thresholds";
import { benchmarkExport } from "../performance/dashboard-benchmark";

describe("performance-regression: export", () => {
  for (const dataset of DATASETS) {
    it(`${dataset}: export generation stays under threshold`, () => {
      const t = thresholdsFor(dataset);
      const r = benchmarkExport(fixtureFor(dataset));
      expect(r.timing.totalMs).toBeLessThanOrEqual(t.export.maxMs);
    });
  }
});
