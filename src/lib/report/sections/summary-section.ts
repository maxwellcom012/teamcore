// Summary section — aggregates the outputs of the previously registered
// sections ONLY. It must never inspect metrics, findings, insights, or
// profiles directly. It runs last (highest order) and re-evaluates its
// siblings through the registry so it always reflects the latest section
// output shape.

import { registerReportSection } from "../core/report-registry";
import { listReportSections } from "../core/report-registry";
import type { ReportSection } from "../core/report-result";
import { unique } from "./_utils";

registerReportSection({
  id: "summary",
  title: "Summary",
  category: "summary",
  order: 999,
  priority: 999, // runs last so all sibling sections are already defined
  evaluate: (ctx) => {
    const sections: ReportSection[] = [];
    for (const def of listReportSections()) {
      if (def.id === "summary") continue;
      try {
        const rendered = def.evaluate(ctx);
        if (rendered) sections.push(rendered);
      } catch {
        // ignore — summary is best-effort composition
      }
    }

    if (sections.length === 0) return null;

    const strengths = unique(sections.flatMap((s) => s.strengths));
    const weaknesses = unique(sections.flatMap((s) => s.weaknesses));
    const recommendations = unique(sections.flatMap((s) => s.recommendations));
    const profiles = unique(sections.flatMap((s) => s.profiles));
    const metrics = unique(sections.flatMap((s) => s.metrics));
    const findings = unique(sections.flatMap((s) => s.findings));
    const insights = unique(sections.flatMap((s) => s.insights));

    const summary =
      profiles.length > 0
        ? "Aggregated identity, strengths, weaknesses and recommendations across all report sections."
        : "Aggregated observations across all report sections.";

    return {
      id: "summary",
      title: "Summary",
      category: "summary",
      order: 999,
      summary,
      profiles,
      strengths,
      weaknesses,
      recommendations,
      metrics,
      findings,
      insights,
      meta: { aggregatedFromSections: sections.map((s) => s.id) },
    };
  },
});
