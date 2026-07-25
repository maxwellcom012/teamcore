// Centralized performance thresholds for Phase 12B regression tests.
// All numbers are ceilings; tests fail only when a measurement exceeds
// the configured ceiling. Adjust here — never inline in a test file.

export type Dataset = "small" | "medium" | "large";

export interface TimingThreshold {
  /** Max total execution time in milliseconds. */
  maxMs: number;
}

export interface MemoryThreshold {
  /** Max delta of heapUsed (bytes) around the measured block. */
  maxDeltaHeapBytes: number;
  /** Max peak heapUsed (bytes) sampled during the measured block. */
  maxPeakHeapBytes: number;
}

export interface CacheThreshold {
  /** After the first run every stage should be a miss (fresh compute). */
  minMissRatioFirstRun: number;
  /** After warm-cache re-run every stage should be a hit. */
  minHitRatioWarmRun: number;
}

export interface DatasetThresholds {
  workspace: TimingThreshold;
  footballContext: TimingThreshold;
  analytics: TimingThreshold;
  intelligence: TimingThreshold;
  coachInsights: TimingThreshold;
  profiles: TimingThreshold;
  report: TimingThreshold;
  reportTemplate: TimingThreshold;
  dashboard: TimingThreshold;
  export: TimingThreshold;
  memory: MemoryThreshold;
}

// Ceilings are deliberately generous — they exist to catch order-of-magnitude
// regressions on CI, not to enforce micro-optimizations. Tune per phase.
const MB = 1024 * 1024;

export const THRESHOLDS: Record<Dataset, DatasetThresholds> = {
  small: {
    workspace: { maxMs: 2_000 },
    footballContext: { maxMs: 500 },
    analytics: { maxMs: 1_000 },
    intelligence: { maxMs: 500 },
    coachInsights: { maxMs: 500 },
    profiles: { maxMs: 500 },
    report: { maxMs: 500 },
    reportTemplate: { maxMs: 500 },
    dashboard: { maxMs: 500 },
    export: { maxMs: 1_500 },
    memory: { maxDeltaHeapBytes: 128 * MB, maxPeakHeapBytes: 512 * MB },
  },
  medium: {
    workspace: { maxMs: 6_000 },
    footballContext: { maxMs: 1_500 },
    analytics: { maxMs: 3_000 },
    intelligence: { maxMs: 1_500 },
    coachInsights: { maxMs: 1_500 },
    profiles: { maxMs: 1_500 },
    report: { maxMs: 1_500 },
    reportTemplate: { maxMs: 1_500 },
    dashboard: { maxMs: 1_500 },
    export: { maxMs: 3_000 },
    memory: { maxDeltaHeapBytes: 256 * MB, maxPeakHeapBytes: 1024 * MB },
  },
  large: {
    workspace: { maxMs: 20_000 },
    footballContext: { maxMs: 5_000 },
    analytics: { maxMs: 10_000 },
    intelligence: { maxMs: 5_000 },
    coachInsights: { maxMs: 5_000 },
    profiles: { maxMs: 5_000 },
    report: { maxMs: 5_000 },
    reportTemplate: { maxMs: 5_000 },
    dashboard: { maxMs: 5_000 },
    export: { maxMs: 10_000 },
    memory: { maxDeltaHeapBytes: 512 * MB, maxPeakHeapBytes: 2048 * MB },
  },
};

export const CACHE_THRESHOLDS: CacheThreshold = {
  minMissRatioFirstRun: 1.0,
  minHitRatioWarmRun: 1.0,
};

export function thresholdsFor(dataset: Dataset): DatasetThresholds {
  return THRESHOLDS[dataset];
}
