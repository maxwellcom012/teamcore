// Public benchmark surface. Import from `@/tests/performance` to run any
// individual benchmark or aggregate all of them against the standard fixtures.

export * from "./benchmark-utils";
export * from "./analytics-benchmark";
export * from "./workspace-benchmark";
export * from "./pipeline-benchmark";
export * from "./report-benchmark";
export * from "./dashboard-benchmark";
export * from "./memory-benchmark";

import type { MatchFixture } from "../fixtures/match-fixtures";
import {
  emptyMatchFixture,
  largeMatchFixture,
  mediumMatchFixture,
  smallMatchFixture,
} from "../fixtures/match-fixtures";
import { benchmarkFootballContext, benchmarkAnalytics } from "./analytics-benchmark";
import { benchmarkWorkspace } from "./workspace-benchmark";
import { benchmarkPipeline, type PipelineBenchmark } from "./pipeline-benchmark";
import { benchmarkReport, benchmarkReportTemplate } from "./report-benchmark";
import { benchmarkDashboard, benchmarkExport } from "./dashboard-benchmark";
import { benchmarkMemory } from "./memory-benchmark";
import type { BenchmarkResult, MemoryBenchmark } from "./benchmark-utils";

export interface FixtureBenchmarkSuite {
  dataset: string;
  events: number;
  footballContext: BenchmarkResult;
  analytics: BenchmarkResult;
  workspace: BenchmarkResult;
  pipeline: PipelineBenchmark;
  report: BenchmarkResult;
  reportTemplate: BenchmarkResult;
  dashboard: BenchmarkResult;
  export: BenchmarkResult;
  memory: MemoryBenchmark;
}

export function benchmarkFixture(fixture: MatchFixture): FixtureBenchmarkSuite {
  return {
    dataset: fixture.name,
    events: fixture.events.length,
    footballContext: benchmarkFootballContext(fixture),
    analytics: benchmarkAnalytics(fixture),
    workspace: benchmarkWorkspace(fixture),
    pipeline: benchmarkPipeline(fixture),
    report: benchmarkReport(fixture),
    reportTemplate: benchmarkReportTemplate(fixture),
    dashboard: benchmarkDashboard(fixture),
    export: benchmarkExport(fixture),
    memory: benchmarkMemory(fixture),
  };
}

export function standardFixtures(): MatchFixture[] {
  return [smallMatchFixture(), mediumMatchFixture(), largeMatchFixture()];
}

export function benchmarkStandardFixtures(): FixtureBenchmarkSuite[] {
  return standardFixtures().map(benchmarkFixture);
}

// Exposed for callers that want to include an empty baseline.
export { emptyMatchFixture };
