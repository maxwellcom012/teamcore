// Dashboard Integration.
//
// runDashboard() consumes an already-run workspace and never triggers a
// pipeline re-run.

import { describe, it, expect } from "vitest";
import { runDashboard } from "@/lib/dashboard/core/dashboard-engine";
import { runTestWorkspace } from "@/tests/helpers";
import { mediumMatchFixture } from "@/tests/fixtures";
import "@/lib/dashboard"; // ensure widget registry is populated

describe("integration: dashboard", () => {
  it("builds widgets from an existing workspace without rerunning engines", () => {
    const f = mediumMatchFixture();
    const { handle, state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const runsBefore = state.diagnostics.runs;

    const result = runDashboard(state);

    expect(result.workspaceId).toBe(state.id);
    expect(Array.isArray(result.widgets)).toBe(true);
    expect(typeof result.generatedAt).toBe("string");
    // Workspace state must not have been mutated by dashboard.
    expect(handle.get().diagnostics.runs).toBe(runsBefore);
  });

  it("returns widgets sorted by priority then category then id", () => {
    const f = mediumMatchFixture();
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const { widgets } = runDashboard(state);
    for (let i = 1; i < widgets.length; i++) {
      const a = widgets[i - 1]!;
      const b = widgets[i]!;
      if (a.priority !== b.priority) {
        expect(a.priority).toBeLessThan(b.priority);
      } else if (a.category !== b.category) {
        expect(a.category < b.category).toBe(true);
      } else {
        expect(a.id <= b.id).toBe(true);
      }
    }
  });

  it("is deterministic for identical workspace state", () => {
    const f = mediumMatchFixture();
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const a = runDashboard(state).widgets.map((w) => w.id);
    const b = runDashboard(state).widgets.map((w) => w.id);
    expect(a).toEqual(b);
  });
});
