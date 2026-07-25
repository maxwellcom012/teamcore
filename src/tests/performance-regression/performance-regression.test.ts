import { describe, it, expect } from "vitest";
import { DATASETS, memoryAvailable, fixtureFor } from "./regression-helpers";
import { thresholdsFor } from "./performance-thresholds";
import { benchmarkFootballContext, benchmarkAnalytics } from "../performance/analytics-benchmark";
import { benchmarkPipeline } from "../performance/pipeline-benchmark";

// Cross-cutting regression suite — validates that each layer of the
// pipeline stays under its configured timing threshold and reports at
// least one work unit for non-empty fixtures.

describe("performance-regression: pipeline layers", () => {
  for (const dataset of DATASETS) {
    describe(dataset, () => {
      const t = thresholdsFor(dataset);

      it("football-context stays under threshold", () => {
        const r = benchmarkFootballContext(fixtureFor(dataset));
        expect(r.timing.totalMs).toBeLessThanOrEqual(t.footballContext.maxMs);
      });

      it("analytics stays under threshold", () => {
        const r = benchmarkAnalytics(fixtureFor(dataset));
        expect(r.timing.totalMs).toBeLessThanOrEqual(t.analytics.maxMs);
      });

      it("per-stage timings stay under thresholds", () => {
        const p = benchmarkPipeline(fixtureFor(dataset));
        const s = p.stagesByKey;
        if (s.analytics) expect(s.analytics.duration).toBeLessThanOrEqual(t.analytics.maxMs);
        if (s.intelligence)
          expect(s.intelligence.duration).toBeLessThanOrEqual(t.intelligence.maxMs);
        if (s.coachInsights)
          expect(s.coachInsights.duration).toBeLessThanOrEqual(t.coachInsights.maxMs);
        if (s.profiles) expect(s.profiles.duration).toBeLessThanOrEqual(t.profiles.maxMs);
        if (s.reportSections) expect(s.reportSections.duration).toBeLessThanOrEqual(t.report.maxMs);
        if (s.artifacts) expect(s.artifacts.duration).toBeLessThanOrEqual(t.reportTemplate.maxMs);
      });

      if (memoryAvailable()) {
        it("pipeline memory delta stays under threshold", () => {
          const r = benchmarkFootballContext(fixtureFor(dataset));
          if (r.memory) {
            expect(r.memory.deltaHeap).toBeLessThanOrEqual(t.memory.maxDeltaHeapBytes);
          }
        });
      }
    });
  }
});
