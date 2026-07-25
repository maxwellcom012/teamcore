// Full workspace pipeline benchmark. Executes each pipeline stage exactly
// once per invocation via handle.run() and derives per-stage timings from
// AnalysisWorkspace.stages (no engine reruns beyond the benchmark itself).

import { createTestWorkspace } from "../helpers/workspace-helpers";
import type { MatchFixture } from "../fixtures/match-fixtures";
import {
  sampleMemory,
  summarizeWorkspace,
  time,
  type BenchmarkResult,
} from "./benchmark-utils";
import { disposeWorkspace } from "@/lib/workspace/core/workspace-engine";

export interface WorkspaceBenchmarkOptions {
  iterations?: number;
  dispose?: boolean;
}

export function benchmarkWorkspace(
  fixture: MatchFixture,
  opts: WorkspaceBenchmarkOptions = {},
): BenchmarkResult {
  const iterations = opts.iterations ?? 1;
  const dispose = opts.dispose ?? true;

  let lastTotalMs = 0;
  let lastState: ReturnType<ReturnType<typeof createTestWorkspace>["get"]> | null = null;
  let handleForDispose: ReturnType<typeof createTestWorkspace> | null = null;
  let memory;

  const timing = time(
    `workspace:${fixture.name}`,
    () => {
      const handle = createTestWorkspace({
        events: fixture.events,
        orientation: fixture.orientation,
      });
      memory = sampleMemory(`workspace:${fixture.name}`, () => {
        const t0 =
          typeof performance !== "undefined" && typeof performance.now === "function"
            ? performance.now()
            : Date.now();
        lastState = handle.run();
        const t1 =
          typeof performance !== "undefined" && typeof performance.now === "function"
            ? performance.now()
            : Date.now();
        lastTotalMs = t1 - t0;
      });
      if (dispose) disposeWorkspace(handle);
      else handleForDispose = handle;
    },
    iterations,
  );

  const workspace = lastState ? summarizeWorkspace(lastState, lastTotalMs) : undefined;

  if (handleForDispose && dispose) disposeWorkspace(handleForDispose);

  return {
    name: "workspace",
    dataset: fixture.name,
    timing,
    memory,
    workspace,
    meta: { events: fixture.events.length },
  };
}
