// Report Engine — unit tests.
// Section generation, ordering, and omission of null sections.

import { describe, it, expect } from "vitest";
import { runReport } from "@/lib/report/core/report-engine";
import {
  listReportSections,
  registerReportSection,
} from "@/lib/report/core/report-registry";
import { buildAnalyticsContext, runMetrics } from "@/lib/analytics/core/analytics-engine";
import { runIntelligence } from "@/lib/intelligence/core/intelligence-engine";
import { runCoachInsights } from "@/lib/coach-insights/core/insight-engine";
import { runProfiles } from "@/lib/profile/core/profile-engine";
import { mediumMatchFixture } from "@/tests/fixtures";
import { assertNonEmpty } from "@/tests/helpers";

function pipelineInputs() {
  const f = mediumMatchFixture();
  const analytics = buildAnalyticsContext({ events: f.events, orientation: f.orientation });
  const metrics = runMetrics(analytics);
  const intel = runIntelligence({ analytics, metrics });
  const insights = runCoachInsights({ findings: intel.findings, metrics });
  const profiles = runProfiles({
    insights: insights.insights,
    findings: intel.findings,
    metrics,
  });
  return {
    metrics,
    findings: intel.findings,
    insights: insights.insights,
    profiles: profiles.profiles,
  };
}

describe("report: registry & section generation", () => {
  it("loads built-in sections", () => {
    assertNonEmpty(listReportSections(), "listReportSections()");
  });

  it("generates sections from the pipeline result", () => {
    const inputs = pipelineInputs();
    const result = runReport(inputs);
    expect(result.evaluatedSections).toBe(listReportSections().length);
    expect(result.emittedSections).toBe(result.sections.length);
    expect(result.sections.every((s) => typeof s.id === "string")).toBe(true);
  });
});

describe("report: ordering & null omission", () => {
  it("sorts sections by ascending order", () => {
    const inputs = pipelineInputs();
    const result = runReport(inputs);
    const orders = result.sections.map((s) => s.order);
    const sorted = [...orders].sort((a, b) => a - b);
    expect(orders).toEqual(sorted);
  });

  it("silently omits sections whose evaluate returns null", () => {
    // Register an always-null section: it must never appear in the output.
    const nullSectionId = "__test_null_section__";
    registerReportSection({
      id: nullSectionId,
      title: "Null Section",
      category: "overview",
      order: 999,
      evaluate: () => null,
    });
    const inputs = pipelineInputs();
    const result = runReport(inputs);
    expect(result.sections.find((s) => s.id === nullSectionId)).toBeUndefined();
  });

  it("swallows section errors instead of crashing the engine", () => {
    const throwId = "__test_throw_section__";
    registerReportSection({
      id: throwId,
      title: "Throwing",
      category: "overview",
      order: 998,
      evaluate: () => {
        throw new Error("boom");
      },
    });
    const inputs = pipelineInputs();
    const result = runReport(inputs);
    expect(result.sections.find((s) => s.id === throwId)).toBeUndefined();
  });
});
