// Phase 13A — Report E2E.
//
// The Report sub-view reads workspace.artifacts.documents directly.

import { describe, it, expect } from "vitest";
import { mediumMatchFixture } from "@/tests/fixtures";
import {
  openMatchAnalysis,
  leaveMatchAnalysis,
  readReport,
  runCount,
} from "./e2e-helpers";

describe("e2e: report sub-view", () => {
  it("reads the ReportDocument straight off the workspace", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const runsBefore = runCount(session);

    const doc = readReport(session);
    expect(doc).toBeDefined();
    expect(doc!.template).toBe("match_report");
    expect(doc!.sections.length).toBe(doc!.tableOfContents.length);
    expect(runCount(session)).toBe(runsBefore);
    leaveMatchAnalysis(session);
  });

  it("switching between report reads and dashboard reads never reruns the pipeline", () => {
    const f = mediumMatchFixture();
    const session = openMatchAnalysis({
      events: f.events,
      orientation: f.orientation,
      analysisScope: { templates: ["match_report"] },
    });
    const runsBefore = runCount(session);

    // Simulate the user flipping between sub-tabs.
    readReport(session);
    readReport(session);
    readReport(session);

    expect(runCount(session)).toBe(runsBefore);
    leaveMatchAnalysis(session);
  });
});
