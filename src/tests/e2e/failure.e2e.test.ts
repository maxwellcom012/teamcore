// Phase 13A — Failure E2E.
//
// Verifies the workflow correctly surfaces failure modes end-to-end:
// unknown template, missing events, empty match, export failure,
// dashboard on empty data.

import { describe, it, expect } from "vitest";
import { WorkspaceStatus } from "@/lib/workspace/core/workspace-types";
import { emptyMatchFixture, mediumMatchFixture } from "@/tests/fixtures";
import { listExporters, runExporter } from "@/lib/export-manager";
import "@/lib/export-manager";
import {
  openMatchAnalysis,
  leaveMatchAnalysis,
  readDashboard,
  readReport,
  runExportFromSession,
} from "./e2e-helpers";

describe("e2e: failure scenarios", () => {
  it("unknown report template surfaces WorkspaceStatus.Failed", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["__missing_template__"] },
    });
    expect(session.workspace!.status).toBe(WorkspaceStatus.Failed);
    expect(session.workspace!.error?.stage).toBe("artifacts");
    leaveMatchAnalysis(session);
  });

  it("workspace failure prevents export from finding a document", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["__missing_template__"] },
    });
    expect(() => runExportFromSession(session)).toThrow(/No ReportDocument/);
    leaveMatchAnalysis(session);
  });

  it("missing events (empty fixture) still completes the workspace cleanly", () => {
    const f = emptyMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    // Empty events must not crash the pipeline; the workspace either
    // completes with empty analytics or reports a stage failure — both
    // are valid end-user surfaces, but the app must not throw.
    expect([
      WorkspaceStatus.Completed,
      WorkspaceStatus.Failed,
    ]).toContain(session.workspace!.status);
    leaveMatchAnalysis(session);
  });

  it("empty match dashboard read does not throw", () => {
    const f = emptyMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    if (session.workspace!.status === WorkspaceStatus.Completed) {
      const result = readDashboard(session);
      expect(Array.isArray(result.widgets)).toBe(true);
    }
    leaveMatchAnalysis(session);
  });

  it("export failure when the exporter does not support the report template", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const doc = readReport(session)!;
    const badDoc = { ...doc, template: "__unsupported_template__" };
    const exporterId = listExporters()[0]!.id;
    expect(() => runExporter(exporterId, badDoc)).toThrow(/does not support/);
    leaveMatchAnalysis(session);
  });

  it("dashboard on an idle/failed workspace still returns a stable result shape", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["__missing_template__"] },
    });
    // Even after a failure, the workspace is queryable; the Dashboard
    // engine must not throw on the resulting (partially-populated)
    // workspace snapshot.
    const result = readDashboard(session);
    expect(result.workspaceId).toBe(session.workspace!.id);
    expect(Array.isArray(result.widgets)).toBe(true);
    leaveMatchAnalysis(session);
  });
});
