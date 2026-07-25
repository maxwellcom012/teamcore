// Report Template Engine — unit tests.
// Template lookup, document generation, TOC generation.

import { describe, it, expect } from "vitest";
import {
  runTemplate,
} from "@/lib/report-template/core/template-engine";
import {
  getReportTemplate,
  hasReportTemplate,
  listReportTemplates,
  registerReportTemplate,
} from "@/lib/report-template/core/template-registry";
import { runReport } from "@/lib/report/core/report-engine";
import { buildAnalyticsContext, runMetrics } from "@/lib/analytics/core/analytics-engine";
import { runIntelligence } from "@/lib/intelligence/core/intelligence-engine";
import { runCoachInsights } from "@/lib/coach-insights/core/insight-engine";
import { runProfiles } from "@/lib/profile/core/profile-engine";
import { mediumMatchFixture } from "@/tests/fixtures";
import { buildMatchMetadata } from "@/tests/builders";
import { assertNonEmpty } from "@/tests/helpers";

function pipelineSections() {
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
  return runReport({
    metrics,
    findings: intel.findings,
    insights: insights.insights,
    profiles: profiles.profiles,
  }).sections;
}

describe("report-template: registry & lookup", () => {
  it("loads built-in templates including match_report", () => {
    const templates = listReportTemplates();
    assertNonEmpty(templates, "listReportTemplates()");
    expect(hasReportTemplate("match_report")).toBe(true);
    expect(getReportTemplate("match_report").id).toBe("match_report");
  });

  it("throws on unknown template", () => {
    expect(() => getReportTemplate("__missing__")).toThrow(/Unknown report template/);
  });

  it("rejects duplicate template registration", () => {
    const template: import("@/lib/report-template/core/template-types").ReportTemplateDefinition = {
      id: "__test_dup_template__",
      title: "Dup",
      supportedScopes: ["match"],
      sections: [],
      build: (ctx) => ({
        id: "__test_dup_template__",
        title: "Dup",
        template: "__test_dup_template__",
        scope: ctx.scope,
        sections: [],
        tableOfContents: [],
        generatedAt: new Date().toISOString(),
        metadata: {},
      }),
    };
    registerReportTemplate(template);
    expect(() => registerReportTemplate(template)).toThrow(/already registered/);
  });
});

describe("report-template: document & TOC generation", () => {
  it("generates a ReportDocument with an ordered TOC matching sections", () => {
    const sections = pipelineSections();
    const doc = runTemplate("match_report", {
      sections,
      match: buildMatchMetadata(),
    });
    expect(doc.template).toBe("match_report");
    expect(doc.scope).toBe("match");
    expect(doc.sections.length).toBeGreaterThan(0);
    expect(doc.tableOfContents).toHaveLength(doc.sections.length);

    doc.tableOfContents.forEach((entry, i) => {
      expect(entry.id).toBe(doc.sections[i]!.id);
      expect(entry.title).toBe(doc.sections[i]!.title);
      if (i > 0) {
        expect(entry.order).toBeGreaterThan(doc.tableOfContents[i - 1]!.order);
      }
    });
  });

  it("throws when the requested scope is unsupported", () => {
    const sections = pipelineSections();
    expect(() =>
      runTemplate("match_report", {
        sections,
        scope: "player",
      }),
    ).toThrow(/does not support scope/);
  });

  it("silently omits sections that are missing from the input", () => {
    // Only supply an arbitrary subset — template must still assemble.
    const all = pipelineSections();
    const subset = all.slice(0, Math.min(2, all.length));
    const doc = runTemplate("match_report", {
      sections: subset,
      match: buildMatchMetadata(),
    });
    // Document sections must be a subset of provided sections.
    for (const s of doc.sections) {
      expect(subset.find((x) => x.id === s.id)).toBeDefined();
    }
    expect(doc.tableOfContents).toHaveLength(doc.sections.length);
  });
});
