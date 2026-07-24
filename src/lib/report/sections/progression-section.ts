import { registerReportSection } from "../core/report-registry";
import { keepDefined } from "./_utils";

registerReportSection({
  id: "progression",
  title: "Progression",
  category: "progression",
  order: 30,
  priority: 30,
  requiresProfiles: ["progression.profile"],
  requiresInsights: ["progression.insight"],
  requiresFindings: ["progression_style"],
  requiresMetrics: [
    "vertical_progression_share",
    "lateral_circulation_share",
    "possession_share",
    "direct_play_index",
  ],
  evaluate: (ctx) => {
    const profile = ctx.getProfile("progression.profile");
    const insight = ctx.getInsight("progression.insight");
    const finding = ctx.getFinding("progression_style");
    if (!profile && !insight && !finding) return null;

    const summary = profile
      ? `${profile.title}: ${profile.style}. ${profile.description}`
      : (finding?.summary ?? insight?.summary ?? "Progression phase observed.");

    return {
      id: "progression",
      title: "Progression",
      category: "progression",
      order: 30,
      summary,
      profiles: profile ? [profile.id] : [],
      strengths: keepDefined([profile ? `Identified style — ${profile.style}` : undefined]),
      weaknesses: keepDefined([insight?.summary]),
      recommendations: keepDefined([insight?.recommendation]),
      metrics: [
        "vertical_progression_share",
        "lateral_circulation_share",
        "possession_share",
        "direct_play_index",
      ],
      findings: finding ? [finding.id] : [],
      insights: insight ? [insight.id] : [],
    };
  },
});
