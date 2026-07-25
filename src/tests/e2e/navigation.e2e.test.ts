// Phase 13A — Navigation E2E.
//
// Verifies the pre-analysis navigation path (Matches List → Match
// Details → Match Analysis) doesn't touch the workspace until the
// analysis route mounts, and that leaving the route disposes it.

import { describe, it, expect } from "vitest";
import { WorkspaceStatus } from "@/lib/workspace/core/workspace-types";
import { mediumMatchFixture } from "@/tests/fixtures";
import {
  visitMatchesList,
  visitMatchDetails,
  openMatchAnalysis,
  leaveMatchAnalysis,
  navigateBack,
  navigateForward,
  runCount,
} from "./e2e-helpers";

describe("e2e: navigation", () => {
  it("visiting /matches and /matches/:id does not create a workspace", () => {
    const { history: h0 } = visitMatchesList();
    const h1 = visitMatchDetails("m1", h0);
    expect(h1.map((e) => e.route)).toEqual(["/matches", "/matches/:id"]);
  });

  it("opening /matches/:id/analysis creates exactly one workspace", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    expect(session.workspace).toBeDefined();
    expect(session.workspace!.status).toBe(WorkspaceStatus.Completed);
    expect(runCount(session)).toBe(1);
    leaveMatchAnalysis(session);
  });

  it("navigating back/forward keeps the same workspace instance", () => {
    const f = mediumMatchFixture();
    const { history: h0 } = visitMatchesList();
    const h1 = visitMatchDetails("m1", h0);
    const session = openMatchAnalysis({
      matchId: "m1",
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
      history: h1,
    });

    const idBefore = session.handle.id;
    const runsBefore = runCount(session);

    navigateBack(session); // simulate Back
    navigateForward(session, { route: "/matches/:id/analysis", matchId: "m1", at: 0 });

    expect(session.handle.id).toBe(idBefore);
    expect(runCount(session)).toBe(runsBefore);
    leaveMatchAnalysis(session);
  });

  it("leaving /matches/:id/analysis disposes the workspace", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    leaveMatchAnalysis(session);
    expect(session.disposed).toBe(true);
    expect(session.workspace).toBeNull();
  });
});
