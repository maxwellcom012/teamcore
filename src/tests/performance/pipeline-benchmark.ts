// Pipeline benchmark. Runs one workspace per fixture, then decomposes the
// timing into per-stage benchmarks (Analytics, Intelligence, Coach Insights,
// Profiles, Report, Report Template a.k.a. artifacts). Pure read of
// AnalysisWorkspace.stages — no engine reruns beyond the workspace run.

import { createTestWorkspace } from "../helpers/workspace-helpers";
import type { MatchFixture } from "../fixtures/match-fixtures";
import {
  sampleMemory,
  summarizeWorkspace,
  time,
  type BenchmarkResult,
  type StageBenchmark,
  type WorkspaceBenchmark,
} from "./benchmark-utils";
import { disposeWorkspace } from "@/lib/workspace/core/workspace-engine";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";

export interface PipelineBenchmark {
  dataset: string;
  totalMs: number;
  workspace: WorkspaceBenchmark;
  stagesByKey: Record<string, StageBenchmark>;
  events: number;
}

export function benchmarkPipeline(fixture: MatchFixture): PipelineBenchmark {
  const handle = createTestWorkspace({
    events: fixture.events,
    orientation: fixture.orientation,
  });
  const t0 = perfNow();
  const state: AnalysisWorkspace = handle.run();
  const totalMs = perfNow() - t0;
  const workspace = summarizeWorkspace(state, totalMs);
  const stagesByKey: Record<string, StageBenchmark> = {};
  for (const s of workspace.stages) stagesByKey[s.key] = s;
  disposeWorkspace(handle);
  return {
    dataset: fixture.name,
    totalMs,
    workspace,
    stagesByKey,
    events: fixture.events.length,
  };
}

export function benchmarkPipelineWithMemory(fixture: MatchFixture): BenchmarkResult {
  let pipeline: PipelineBenchmark | null = null;
  let memory: ReturnType<typeof sampleMemory> | undefined;
  const timing = time(
    `pipeline:${fixture.name}`,
    () => {
      memory = sampleMemory(`pipeline:${fixture.name}`, () => {
        pipeline = benchmarkPipeline(fixture);
      });
    },
    1,
  );
  const p = pipeline as PipelineBenchmark | null;
  return {
    name: "pipeline",
    dataset: fixture.name,
    timing,
    memory,
    workspace: p?.workspace,
    meta: { events: fixture.events.length, stagesByKey: p?.stagesByKey ?? {} },
  };
}

function perfNow(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}
