import { registerReportSection } from "../core/report-registry";
import { keepDefined, unique } from "./_utils";

registerReportSection({
  id: "overview",
  title: "Match Overview",
  category: "overview",
  order: 10,
  priority: 10,
  evaluate: (ctx) => {
    const profiles = Array.from(ctx.profiles.values());
    const profileIds = profiles.map((p) => p.id);
    const findingIds = Array.from(ctx.findings.keys());
    const insightIds = Array.from(ctx.insights.keys());

    const bulletFor = (id: string) => {
      const p = ctx.getProfile(id);
      return p ? `${p.title}: ${p.style}` : undefined;
    };

    const strengths = keepDefined([
      bulletFor("build_up.profile"),
      bulletFor("progression.profile"),
      bulletFor("attacking.profile"),
      bulletFor("defensive.profile"),
      bulletFor("transition.profile"),
      bulletFor("possession.profile"),
    ]);

    const summary =
      profiles.length > 0
        ? "A tactical identity snapshot built from every downstream layer."
        : "No tactical identity established from the available data.";

    return {
      id: "overview",
      title: "Match Overview",
      category: "overview",
      order: 10,
      summary,
      profiles: profileIds,
      strengths,
      weaknesses: [],
      recommendations: [],
      metrics: [],
      findings: findingIds,
      insights: insightIds,
    };
  },
});
