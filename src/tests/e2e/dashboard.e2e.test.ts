// Phase 13A — Dashboard E2E.
//
// The Dashboard sub-view reads the shared workspace; it must not
// trigger a pipeline rerun.

import { describe, it, expect } from "vitest";
import { mediumMatchFixture } from "@/tests/fixtures";
import {
  openMatchAnalysis,
  leaveMatchAnalysis,
  readDashboard,
  runCount,
} from "./e2e-helpers";

describe("e2e: dashboard sub-view", () => {
  it("renders widgets from the existing workspace without a rerun", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const runsBefore = runCount(session);

    const result = readDashboard(session);

    expect(result.workspaceId).toBe(session.workspace!.id);
    expect(Array.isArray(result.widgets)).toBe(true);
    expect(runCount(session)).toBe(runsBefore);
    leaveMatchAnalysis(session);
  });

  it("multiple dashboard reads are deterministic and reuse the workspace", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const runsBefore = runCount(session);

    const a = readDashboard(session).widgets.map((w) => w.id);
    const b = readDashboard(session).widgets.map((w) => w.id);
    const c = readDashboard(session).widgets.map((w) => w.id);

    expect(a).toEqual(b);
    expect(b).toEqual(c);
    expect(runCount(session)).toBe(runsBefore);
    leaveMatchAnalysis(session);
  });
});
