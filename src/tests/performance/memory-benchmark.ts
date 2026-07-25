// Memory benchmark. Wraps sampleMemory around each fixture's full pipeline
// run and returns peak / average / delta heap statistics. No mutation.

import type { MatchFixture } from "../fixtures/match-fixtures";
import { createTestWorkspace } from "../helpers/workspace-helpers";
import { disposeWorkspace } from "@/lib/workspace/core/workspace-engine";
import { sampleMemory, type MemoryBenchmark } from "./benchmark-utils";

export function benchmarkMemory(fixture: MatchFixture): MemoryBenchmark {
  const handle = createTestWorkspace({
    events: fixture.events,
    orientation: fixture.orientation,
  });
  const mem = sampleMemory(`memory:${fixture.name}`, () => {
    handle.run();
  });
  disposeWorkspace(handle);
  return mem;
}
