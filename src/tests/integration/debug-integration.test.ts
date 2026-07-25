// Debug Integration.
//
// validateWorkspace() reports on the current pipeline state correctly for
// both a healthy run and an idle workspace.

import { describe, it, expect } from "vitest";
import { validateWorkspace, buildPipelineSummary } from "@/lib/workspace/debug";
import { WorkspaceStatus } from "@/lib/workspace/core/workspace-types";
import { createTestWorkspace, runTestWorkspace } from "@/tests/helpers";
import { mediumMatchFixture, emptyMatchFixture } from "@/tests/fixtures";

describe("integration: debug validation", () => {
  it("reports ok=true for a fully populated pipeline", () => {
    const f = mediumMatchFixture();
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const result = validateWorkspace(state);

    expect(result.errors).toEqual([]);
    expect(result.summary.workspaceId).toBe(state.id);
    expect(result.summary.status).toBe(WorkspaceStatus.Completed);
    expect(result.summary.metricCount).toBe(state.analytics!.metrics.length);
    expect(result.summary.reportSectionCount).toBe(state.report!.sections.length);
    expect(result.summary.documentCount).toBe(state.artifacts!.documents.length);
    expect(result.summary.stages.length).toBeGreaterThanOrEqual(6);
    // Registries populated at import time.
    expect(result.summary.registries.metrics).toBeGreaterThan(0);
    expect(result.summary.registries.reportTemplates).toBeGreaterThan(0);
    expect(result.ok).toBe(true);
  });

  it("emits empty_stage warnings when a workspace has no events", () => {
    const f = emptyMatchFixture();
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
    });
    const result = validateWorkspace(state);
    const kinds = new Set(result.warnings.map((w) => w.kind));
    expect(kinds.has("empty_stage")).toBe(true);
  });

  it("buildPipelineSummary is read-only", () => {
    const f = mediumMatchFixture();
    const handle = createTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    handle.run();
    const runsBefore = handle.get().diagnostics.runs;
    const updatedBefore = handle.get().updatedAt;

    const summary = buildPipelineSummary(handle.get());
    expect(summary.workspaceId).toBe(handle.id);

    expect(handle.get().diagnostics.runs).toBe(runsBefore);
    expect(handle.get().updatedAt).toBe(updatedBefore);
  });
});
