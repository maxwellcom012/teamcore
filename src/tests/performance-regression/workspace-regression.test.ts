import { describe, it, expect } from "vitest";
import { DATASETS, fixtureFor } from "./regression-helpers";
import { CACHE_THRESHOLDS, thresholdsFor } from "./performance-thresholds";
import { benchmarkWorkspace } from "../performance/workspace-benchmark";
import { createTestWorkspace } from "../helpers/workspace-helpers";
import { disposeWorkspace } from "@/lib/workspace/core/workspace-engine";

describe("performance-regression: workspace", () => {
  for (const dataset of DATASETS) {
    describe(dataset, () => {
      const t = thresholdsFor(dataset);

      it("total workspace execution stays under threshold", () => {
        const r = benchmarkWorkspace(fixtureFor(dataset));
        expect(r.timing.totalMs).toBeLessThanOrEqual(t.workspace.maxMs);
      });

      it("has a slowest and fastest stage after a run", () => {
        const r = benchmarkWorkspace(fixtureFor(dataset));
        expect(r.workspace).toBeDefined();
        expect(r.workspace!.stages.length).toBeGreaterThan(0);
        expect(r.workspace!.slowestStage).not.toBeNull();
        expect(r.workspace!.fastestStage).not.toBeNull();
        expect(r.workspace!.avgStageMs).toBeGreaterThanOrEqual(0);
      });

      it("first run is entirely cache-miss and warm re-run is entirely cache-hit", () => {
        const fx = fixtureFor(dataset);
        const handle = createTestWorkspace({ events: fx.events, orientation: fx.orientation });
        const first = handle.run();

        const firstStages = Object.values(first.stages);
        const firstMissRatio =
          firstStages.filter((s) => !s.cached).length / Math.max(1, firstStages.length);
        expect(firstMissRatio).toBeGreaterThanOrEqual(CACHE_THRESHOLDS.minMissRatioFirstRun);

        const second = handle.run();
        const secondStages = Object.values(second.stages);
        const warmHitRatio =
          secondStages.filter((s) => s.cached).length / Math.max(1, secondStages.length);
        expect(warmHitRatio).toBeGreaterThanOrEqual(CACHE_THRESHOLDS.minHitRatioWarmRun);

        disposeWorkspace(handle);
      });
    });
  }
});
