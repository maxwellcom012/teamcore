import { registerReportSection } from "../core/report-registry";
import { keepDefined } from "./_utils";

registerReportSection({
  id: "attacking",
  title: "Attacking",
  category: "attacking",
  order: 40,
  priority: 40,
  requiresProfiles: ["attacking.profile"],
  requiresInsights: ["attacking.insight"],
  requiresFindings: ["attacking_style"],
  requiresMetrics: [
    "wing_attacks_pct",
    "central_attacks_pct",
    "half_space_usage",
    "crossing_frequency",
    "through_ball_frequency",
  ],
  evaluate: (ctx) => {
    const profile = ctx.getProfile("attacking.profile");
    const insight = ctx.getInsight("attacking.insight");
    const finding = ctx.getFinding("attacking_style");
    if (!profile && !insight && !finding) return null;

    const summary = profile
      ? `${profile.title}: ${profile.style}. ${profile.description}`
      : (finding?.summary ?? insight?.summary ?? "Attacking phase observed.");

    return {
      id: "attacking",
      title: "Attacking",
      category: "attacking",
      order: 40,
      summary,
      profiles: profile ? [profile.id] : [],
      strengths: keepDefined([profile ? `Identified style — ${profile.style}` : undefined]),
      weaknesses: keepDefined([insight?.summary]),
      recommendations: keepDefined([insight?.recommendation]),
      metrics: [
        "wing_attacks_pct",
        "central_attacks_pct",
        "half_space_usage",
        "crossing_frequency",
        "through_ball_frequency",
      ],
      findings: finding ? [finding.id] : [],
      insights: insight ? [insight.id] : [],
    };
  },
});
