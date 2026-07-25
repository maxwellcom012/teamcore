// Export Integration.
//
// runExporter() consumes an existing ReportDocument and never regenerates
// the report or reruns the workspace.

import { describe, it, expect } from "vitest";
import {
  runExporter,
  runEngine as runExportOneShot,
} from "@/lib/export-manager/core/export-engine";
import { listExporters, findExportersForReport } from "@/lib/export-manager/core/export-registry";
import "@/lib/export-manager"; // ensure exporter registry populated
import { runTestWorkspace } from "@/tests/helpers";
import { mediumMatchFixture } from "@/tests/fixtures";
import { assertNonEmpty } from "@/tests/helpers";

function preparedDocument() {
  const f = mediumMatchFixture();
  const { handle, state } = runTestWorkspace({
    events: f.events,
    orientation: f.orientation,
    analysisScope: { templates: ["match_report"] },
  });
  return { handle, state, doc: state.artifacts!.documents[0]! };
}

describe("integration: export", () => {
  it("has exporters registered for the match_report template", () => {
    assertNonEmpty(listExporters(), "listExporters()");
    const candidates = findExportersForReport("match_report");
    assertNonEmpty(candidates, "findExportersForReport('match_report')");
  });

  it("runExporter produces an ExportArtifact from an existing document", () => {
    const { doc } = preparedDocument();
    const exporterId = findExportersForReport("match_report")[0]!.id;
    const artifact = runExporter(exporterId, doc);

    expect(artifact.exporterId).toBe(exporterId);
    expect(typeof artifact.filename).toBe("string");
    expect(artifact.filename.length).toBeGreaterThan(0);
    expect(typeof artifact.mimeType).toBe("string");
    expect(artifact.metadata.sourceReportTemplate).toBe("match_report");
    expect(artifact.document).toBeDefined();
  });

  it("does not mutate the workspace or the source document", () => {
    const { handle, doc } = preparedDocument();
    const runsBefore = handle.get().diagnostics.runs;
    const docSnapshot = JSON.stringify(doc);
    const exporterId = findExportersForReport("match_report")[0]!.id;

    runExporter(exporterId, doc);
    runExporter(exporterId, doc); // idempotent

    expect(handle.get().diagnostics.runs).toBe(runsBefore);
    expect(JSON.stringify(doc)).toBe(docSnapshot);
  });

  it("runEngine (one-shot) discovers an exporter by template", () => {
    const { doc } = preparedDocument();
    const artifact = runExportOneShot(doc);
    expect(artifact.metadata.sourceReportTemplate).toBe("match_report");
  });

  it("throws when the exporter does not support the report template", () => {
    const { doc } = preparedDocument();
    const exporterId = findExportersForReport("match_report")[0]!.id;
    const badDoc = { ...doc, template: "__unsupported_template__" };
    expect(() => runExporter(exporterId, badDoc)).toThrow(/does not support/);
  });
});
