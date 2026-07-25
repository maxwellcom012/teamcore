// Dashboard + Export generation benchmark. Runs the full pipeline once,
// then measures the presentation-layer transforms against the completed
// workspace/report document.

import { runDashboard } from "@/lib/dashboard/core/dashboard-engine";
import { runExporter } from "@/lib/export-manager/core/export-engine";
import { listExporters } from "@/lib/export-manager/core/export-registry";
import type { MatchFixture } from "../fixtures/match-fixtures";
import { createTestWorkspace } from "../helpers/workspace-helpers";
import { disposeWorkspace } from "@/lib/workspace/core/workspace-engine";
import {
  sampleMemory,
  time,
  type BenchmarkResult,
} from "./benchmark-utils";

export function benchmarkDashboard(fixture: MatchFixture): BenchmarkResult {
  const handle = createTestWorkspace({
    events: fixture.events,
    orientation: fixture.orientation,
  });
  const state = handle.run();
  let memory;
  const timing = time(
    `dashboard:${fixture.name}`,
    () => {
      memory = sampleMemory(`dashboard:${fixture.name}`, () => {
        runDashboard(state);
      });
    },
    1,
  );
  disposeWorkspace(handle);
  return { name: "dashboard", dataset: fixture.name, timing, memory };
}

export function benchmarkExport(fixture: MatchFixture): BenchmarkResult {
  const handle = createTestWorkspace({
    events: fixture.events,
    orientation: fixture.orientation,
  });
  const state = handle.run();
  const document =
    state.artifacts?.documents?.[0] ?? state.documents?.documents?.[0];

  let memory;
  const timing = time(
    `export:${fixture.name}`,
    () => {
      memory = sampleMemory(`export:${fixture.name}`, () => {
        if (!document) return;
        const exporters = listExporters().filter((e) =>
          e.supportedReportTemplates.includes(document.template),
        );
        for (const exporter of exporters) {
          try {
            runExporter(exporter.id, document);
          } catch {
            // Benchmark tolerates individual exporter failures.
          }
        }
      });
    },
    1,
  );
  disposeWorkspace(handle);
  return {
    name: "export",
    dataset: fixture.name,
    timing,
    memory,
    meta: { hasDocument: Boolean(document) },
  };
}
