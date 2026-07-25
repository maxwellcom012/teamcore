// Report Integration.
//
// Consumers must be able to render straight off workspace.artifacts.documents
// without triggering any regeneration.

import { describe, it, expect } from "vitest";
import { runTestWorkspace } from "@/tests/helpers";
import { mediumMatchFixture } from "@/tests/fixtures";

describe("integration: report consumption", () => {
  it("exposes ReportDocument on artifacts.documents after a run", () => {
    const f = mediumMatchFixture();
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    expect(state.artifacts).toBeDefined();
    expect(state.artifacts!.documents.length).toBeGreaterThan(0);
    const doc = state.artifacts!.documents[0]!;
    expect(doc.template).toBe("match_report");
    expect(doc.sections.length).toBe(doc.tableOfContents.length);
  });

  it("reading the document does not mutate the workspace or trigger a re-run", () => {
    const f = mediumMatchFixture();
    const { handle, state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const runsBefore = state.diagnostics.runs;
    const updatedBefore = state.updatedAt;

    // Simulate a report page reading the document.
    const doc = handle.get().artifacts!.documents[0]!;
    JSON.stringify(doc);

    expect(handle.get().diagnostics.runs).toBe(runsBefore);
    expect(handle.get().updatedAt).toBe(updatedBefore);
  });

  it("multiple templates in scope produce multiple documents in order", () => {
    const f = mediumMatchFixture();
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report", "match_report"] },
    });
    // Two entries requested, two documents produced (idempotent template).
    expect(state.artifacts!.documents).toHaveLength(2);
    for (const d of state.artifacts!.documents) {
      expect(d.template).toBe("match_report");
    }
  });
});
