// Phase 13A — Match Analysis E2E.
//
// Full user journey: list → details → analysis → workspace populated.

import { describe, it, expect } from "vitest";
import { WorkspaceStatus } from "@/lib/workspace/core/workspace-types";
import { mediumMatchFixture, smallMatchFixture } from "@/tests/fixtures";
import {
  visitMatchesList,
  visitMatchDetails,
  openMatchAnalysis,
  leaveMatchAnalysis,
  runCount,
} from "./e2e-helpers";

describe("e2e: match analysis journey", () => {
  it("Matches List → Match Details → Match Analysis produces a completed workspace", () => {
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

    const ws = session.workspace!;
    expect(ws.status).toBe(WorkspaceStatus.Completed);
    expect(ws.error).toBeUndefined();
    expect(ws.analytics).toBeDefined();
    expect(ws.intelligence).toBeDefined();
    expect(ws.coachInsights).toBeDefined();
    expect(ws.profiles).toBeDefined();
    expect(ws.report).toBeDefined();
    expect(ws.artifacts?.documents.length).toBeGreaterThan(0);

    // History reflects the full path.
    expect(session.history.map((e) => e.route)).toEqual([
      "/matches",
      "/matches/:id",
      "/matches/:id/analysis",
    ]);
    leaveMatchAnalysis(session);
  });

  it("uses the small fixture end-to-end without errors", () => {
    const f = smallMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    expect(session.workspace!.status).toBe(WorkspaceStatus.Completed);
    expect(runCount(session)).toBe(1);
    leaveMatchAnalysis(session);
  });

  it("the workspace's match id matches the route parameter", () => {
    const f = smallMatchFixture();
    const session = openMatchAnalysis({
      matchId: "match_route_42",
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    expect(session.workspace!.match.matchId).toBe("match_route_42");
    leaveMatchAnalysis(session);
  });
});
