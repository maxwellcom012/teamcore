// Phase 13A — Workspace Lifecycle E2E.
//
// One workspace per session. Sub-views share it. Leaving disposes it.
// Reopening creates a fresh instance.

import { describe, it, expect } from "vitest";
import { mediumMatchFixture } from "@/tests/fixtures";
import { WorkspaceStatus } from "@/lib/workspace/core/workspace-types";
import {
  openMatchAnalysis,
  leaveMatchAnalysis,
  readDashboard,
  readReport,
  runExportFromSession,
  runCount,
} from "./e2e-helpers";

describe("e2e: workspace lifecycle", () => {
  it("dashboard + report + export share ONE workspace and ONE pipeline run", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const runsBefore = runCount(session);

    readDashboard(session);
    readReport(session);
    runExportFromSession(session);
    readDashboard(session);
    readReport(session);

    expect(runCount(session)).toBe(runsBefore);
    leaveMatchAnalysis(session);
  });

  it("reopening the analysis route creates a fresh workspace", () => {
    const f = mediumMatchFixture();
    const first = openMatchAnalysis({
      matchId: "m1",
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const firstId = first.handle.id;
    leaveMatchAnalysis(first);

    const second = openMatchAnalysis({
      matchId: "m1",
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    expect(second.handle.id).not.toBe(firstId);
    expect(second.workspace!.status).toBe(WorkspaceStatus.Completed);
    leaveMatchAnalysis(second);
  });

  it("changing match id yields a distinct workspace instance", () => {
    const f = mediumMatchFixture();
    const s1 = openMatchAnalysis({
      matchId: "match_A",
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    leaveMatchAnalysis(s1);

    const s2 = openMatchAnalysis({
      matchId: "match_B",
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    expect(s2.workspace!.match.matchId).toBe("match_B");
    expect(s2.handle.id).not.toBe(s1.handle.id);
    leaveMatchAnalysis(s2);
  });

  it("the workspace remains queryable across simulated sub-view switches", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const wsBefore = session.handle.get();
    readDashboard(session);
    readReport(session);
    const wsAfter = session.handle.get();

    // Identity: same workspace id, same run count, same updatedAt.
    expect(wsAfter.id).toBe(wsBefore.id);
    expect(wsAfter.diagnostics.runs).toBe(wsBefore.diagnostics.runs);
    expect(wsAfter.updatedAt).toBe(wsBefore.updatedAt);
    leaveMatchAnalysis(session);
  });
});
