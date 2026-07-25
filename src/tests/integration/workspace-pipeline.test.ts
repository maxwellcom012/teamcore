// Complete Workspace Pipeline — integration.
//
// Executes the full stack: Football Context → Analytics → Intelligence →
// Coach Insights → Profiles → Report → Report Template → Workspace.
// Verifies each stage runs and populates its slot on the workspace.

import { describe, it, expect } from "vitest";
import { WorkspaceStatus } from "@/lib/workspace/core/workspace-types";
import { runTestWorkspace } from "@/tests/helpers";
import { mediumMatchFixture } from "@/tests/fixtures";
import { assertNonEmpty } from "@/tests/helpers";

describe("integration: complete workspace pipeline", () => {
  it("runs every stage and completes successfully", () => {
    const f = mediumMatchFixture();
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });

    expect(state.status).toBe(WorkspaceStatus.Completed);
    expect(state.error).toBeUndefined();

    // Every canonical stage has execution metadata.
    for (const key of [
      "analytics",
      "intelligence",
      "coachInsights",
      "profiles",
      "reportSections",
      "artifacts",
    ] as const) {
      expect(state.stages[key]).toBeDefined();
      expect(state.stages[key]!.cached).toBe(false);
      expect(state.stages[key]!.error).toBeUndefined();
    }
  });

  it("populates all workspace slots with non-empty data", () => {
    const f = mediumMatchFixture();
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });

    assertNonEmpty(state.analytics!.metrics, "analytics.metrics");
    expect(state.intelligence).toBeDefined();
    expect(state.coachInsights).toBeDefined();
    expect(state.profiles).toBeDefined();
    assertNonEmpty(state.report!.sections, "report.sections");
    assertNonEmpty(state.artifacts!.documents, "artifacts.documents");
    // Backwards-compat alias mirrors artifacts.
    expect(state.documents).toEqual(state.artifacts);
  });

  it("propagates football context (possessions, events) through analytics", () => {
    const f = mediumMatchFixture();
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
    });
    const analytics = state.analytics!.context;
    expect(analytics.events.length).toBe(f.events.length);
    expect(analytics.contexts.length).toBe(f.events.length);
    expect(analytics.pairs.length).toBe(f.events.length);
  });

  it("produces a ReportDocument per requested template", () => {
    const f = mediumMatchFixture();
    const { state } = runTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    expect(state.artifacts!.documents).toHaveLength(1);
    const doc = state.artifacts!.documents[0]!;
    expect(doc.template).toBe("match_report");
    expect(doc.sections.length).toBeGreaterThan(0);
    expect(doc.tableOfContents).toHaveLength(doc.sections.length);
  });
});
