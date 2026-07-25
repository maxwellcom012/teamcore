// Phase 13A — Export E2E.
//
// The Export action runs against the workspace's existing
// ReportDocument. It must not regenerate the report or rerun the
// pipeline.

import { describe, it, expect } from "vitest";
import { mediumMatchFixture } from "@/tests/fixtures";
import { listExporters } from "@/lib/export-manager";
import "@/lib/export-manager";
import {
  openMatchAnalysis,
  leaveMatchAnalysis,
  runExportFromSession,
  runCount,
} from "./e2e-helpers";

describe("e2e: export sub-view", () => {
  it("runs an exporter against the workspace's existing document", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const runsBefore = runCount(session);

    const artifact = runExportFromSession(session);

    expect(artifact.exporterId).toBeDefined();
    expect(typeof artifact.filename).toBe("string");
    expect(artifact.metadata.sourceReportTemplate).toBe("match_report");
    expect(runCount(session)).toBe(runsBefore);
    leaveMatchAnalysis(session);
  });

  it("multiple exports do not mutate the workspace", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const runsBefore = runCount(session);
    const updatedBefore = session.workspace!.updatedAt;

    const first = runExportFromSession(session);
    const second = runExportFromSession(session);

    expect(first.exporterId).toBe(second.exporterId);
    expect(runCount(session)).toBe(runsBefore);
    expect(session.handle.get().updatedAt).toBe(updatedBefore);
    leaveMatchAnalysis(session);
  });

  it("uses a specifically requested exporter when supplied", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const exporterId = listExporters()[0]!.id;
    const artifact = runExportFromSession(session, exporterId);
    expect(artifact.exporterId).toBe(exporterId);
    leaveMatchAnalysis(session);
  });
});
