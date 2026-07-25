import { describe, it, expect } from "vitest";
import { DATASETS, fixtureFor, memoryAvailable } from "./regression-helpers";
import { thresholdsFor } from "./performance-thresholds";
import { benchmarkMemory } from "../performance/memory-benchmark";

describe("performance-regression: memory", () => {
  for (const dataset of DATASETS) {
    describe(dataset, () => {
      const t = thresholdsFor(dataset);

      it.skipIf(!memoryAvailable())("pipeline heap delta stays under threshold", () => {
        const m = benchmarkMemory(fixtureFor(dataset));
        expect(m.deltaHeap).toBeLessThanOrEqual(t.memory.maxDeltaHeapBytes);
      });

      it.skipIf(!memoryAvailable())("pipeline peak heap stays under threshold", () => {
        const m = benchmarkMemory(fixtureFor(dataset));
        expect(m.peakHeap).toBeLessThanOrEqual(t.memory.maxPeakHeapBytes);
      });
    });
  }
});
