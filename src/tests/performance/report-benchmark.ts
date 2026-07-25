// Report + Report Template stage benchmarks. Reads pre-computed stage
// timings from a completed AnalysisWorkspace (no engine reruns).

import type { MatchFixture } from "../fixtures/match-fixtures";
import { benchmarkPipeline } from "./pipeline-benchmark";
import type { BenchmarkResult, StageBenchmark } from "./benchmark-utils";

export function benchmarkReport(fixture: MatchFixture): BenchmarkResult {
  const pipeline = benchmarkPipeline(fixture);
  const stage: StageBenchmark | undefined = pipeline.stagesByKey["reportSections"];
  const duration = stage?.duration ?? 0;
  return {
    name: "report",
    dataset: fixture.name,
    timing: {
      label: `report:${fixture.name}`,
      iterations: 1,
      totalMs: duration,
      avgMs: duration,
      minMs: duration,
      maxMs: duration,
    },
    workspace: pipeline.workspace,
    meta: { stage },
  };
}

export function benchmarkReportTemplate(fixture: MatchFixture): BenchmarkResult {
  const pipeline = benchmarkPipeline(fixture);
  // Template execution is folded into the `artifacts` stage.
  const stage: StageBenchmark | undefined = pipeline.stagesByKey["artifacts"];
  const duration = stage?.duration ?? 0;
  return {
    name: "report-template",
    dataset: fixture.name,
    timing: {
      label: `report-template:${fixture.name}`,
      iterations: 1,
      totalMs: duration,
      avgMs: duration,
      minMs: duration,
      maxMs: duration,
    },
    workspace: pipeline.workspace,
    meta: { stage },
  };
}
