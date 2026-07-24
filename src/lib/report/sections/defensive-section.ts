import { registerReportSection } from "../core/report-registry";
import { keepDefined } from "./_utils";

registerReportSection({
  id: "defensive",
  title: "Defensive",
  category: "defensive",
  order: 50,
  priority: 50,
  requiresProfiles: ["defensive.profile"],
  requiresInsights: ["defensive.insight"],
  requiresFindings: ["defensive_style"],
  requiresMetrics: [
    "defensive_line_height",
    "ppda",
    "high_press_intensity",
    "block_compactness",
  ],
  evaluate: (ctx) => {
    const profile = ctx.getProfile("defensive.profile");
    const insight = ctx.getInsight("defensive.insight");
    const finding = ctx.getFinding("defensive_style");
    if (!profile && !insight && !finding) return null;

    const summary = profile
      ? `${profile.title}: ${profile.style}. ${profile.description}`
      : (finding?.summary ?? insight?.summary ?? "Defensive phase observed.");

    return {
      id: "defensive",
      title: "Defensive",
      category: "defensive",
      order: 50,
      summary,
      profiles: profile ? [profile.id] : [],
      strengths: keepDefined([profile ? `Identified style — ${profile.style}` : undefined]),
      weaknesses: keepDefined([insight?.summary]),
      recommendations: keepDefined([insight?.recommendation]),
      metrics: [
        "defensive_line_height",
        "ppda",
        "high_press_intensity",
        "block_compactness",
      ],
      findings: finding ? [finding.id] : [],
      insights: insight ? [insight.id] : [],
    };
  },
});
