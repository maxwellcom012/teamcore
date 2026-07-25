// Analytics-layer benchmark. Measures Football Context build time and
// analytics-engine execution time in isolation. No mutation, no logging.

import {
  buildAnalyticsContext,
  runMetrics,
} from "@/lib/analytics/core/analytics-engine";
import type { MatchFixture } from "../fixtures/match-fixtures";
import { sampleMemory, summarizeWorkspace, time, type BenchmarkResult } from "./benchmark-utils";

export interface AnalyticsBenchmarkOptions {
  iterations?: number;
}

export function benchmarkFootballContext(
  fixture: MatchFixture,
  opts: AnalyticsBenchmarkOptions = {},
): BenchmarkResult {
  const iterations = opts.iterations ?? 1;
  let memory;
  const timing = time(
    `football-context:${fixture.name}`,
    () => {
      memory = sampleMemory(`football-context:${fixture.name}`, () => {
        buildAnalyticsContext({
          events: fixture.events,
          orientation: fixture.orientation,
        });
      });
    },
    iterations,
  );
  return { name: "football-context", dataset: fixture.name, timing, memory };
}

export function benchmarkAnalytics(
  fixture: MatchFixture,
  opts: AnalyticsBenchmarkOptions = {},
): BenchmarkResult {
  const iterations = opts.iterations ?? 1;
  const ctx = buildAnalyticsContext({
    events: fixture.events,
    orientation: fixture.orientation,
  });
  let memory;
  const timing = time(
    `analytics:${fixture.name}`,
    () => {
      memory = sampleMemory(`analytics:${fixture.name}`, () => {
        runMetrics(ctx);
      });
    },
    iterations,
  );
  return {
    name: "analytics",
    dataset: fixture.name,
    timing,
    memory,
    meta: { events: fixture.events.length },
  };
}

// Re-export so consumers of the analytics benchmark can compose workspace
// summaries when they use full pipeline benchmarks.
export { summarizeWorkspace };
