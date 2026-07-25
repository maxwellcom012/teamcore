// Failure Recovery.
//
// Force the pipeline into a failed state and verify status, diagnostics,
// failed stages, and validator output.

import { describe, it, expect } from "vitest";
import { WorkspaceStatus } from "@/lib/workspace/core/workspace-types";
import { validateWorkspace } from "@/lib/workspace/debug";
import { createTestWorkspace, runTestWorkspace } from "@/tests/helpers";
import { smallMatchFixture, mediumMatchFixture } from "@/tests/fixtures";

describe("integration: failure recovery", () => {
  it("fails at the artifacts stage when the requested template is unknown", () => {
    const f = smallMatchFixture();
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["__missing_template__"] },
    });

    expect(state.status).toBe(WorkspaceStatus.Failed);
    expect(state.error).toBeDefined();
    expect(state.error!.stage).toBe("artifacts");
    expect(state.diagnostics.failedStages).toContain("artifacts");
    // Upstream stages should have completed before the failure.
    expect(state.analytics).toBeDefined();
    expect(state.report).toBeDefined();
    expect(state.artifacts).toBeUndefined();
    // Failed stage records an error on its meta.
    expect(state.stages.artifacts?.error).toBeDefined();
  });

  it("validateWorkspace surfaces the failure via warnings/errors", () => {
    const f = smallMatchFixture();
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["__missing_template__"] },
    });
    const result = validateWorkspace(state);
    expect(result.ok).toBe(false);
    expect(result.summary.status).toBe(WorkspaceStatus.Failed);
    expect(result.errors.length).toBeGreaterThan(0);
    const kinds = new Set(result.errors.map((e) => e.kind));
    // Either the top-level workspace_failed or a stage_error should surface.
    expect(kinds.has("workspace_failed") || kinds.has("stage_error")).toBe(true);
  });

  it("recovers on the next run after removing the broken scope", () => {
    // Broken workspace first.
    const f = mediumMatchFixture();
    const badHandle = createTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["__missing_template__"] },
    });
    const bad = badHandle.run();
    expect(bad.status).toBe(WorkspaceStatus.Failed);

    // A fresh workspace with a valid scope must complete cleanly, proving
    // the failure mode was scoped to that instance.
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    expect(state.status).toBe(WorkspaceStatus.Completed);
    expect(state.diagnostics.failedStages).toEqual([]);
  });

  it("idle workspace validator reports empty stages but no errors", () => {
    const f = smallMatchFixture();
    const handle = createTestWorkspace({
      events: f.events,
      orientation: f.orientation,
    });
    // Do NOT run — inspect an idle workspace.
    const result = validateWorkspace(handle.get());
    expect(result.summary.status).toBe(WorkspaceStatus.Idle);
    expect(result.warnings.some((w) => w.kind === "empty_stage")).toBe(true);
    expect(result.errors).toEqual([]);
  });
});
