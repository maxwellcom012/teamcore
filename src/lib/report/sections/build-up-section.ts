import { registerReportSection } from "../core/report-registry";
import { keepDefined } from "./_utils";

registerReportSection({
  id: "build_up",
  title: "Build-up",
  category: "build_up",
  order: 20,
  priority: 20,
  requiresProfiles: ["build_up.profile"],
  requiresInsights: ["build_up.insight"],
  requiresFindings: ["build_up_style"],
  requiresMetrics: [
    "build_up_success_rate",
    "average_build_up_speed",
    "long_ball_share",
    "short_pass_share",
  ],
  evaluate: (ctx) => {
    const profile = ctx.getProfile("build_up.profile");
    const insight = ctx.getInsight("build_up.insight");
    const finding = ctx.getFinding("build_up_style");
    if (!profile && !insight && !finding) return null;

    const summary = profile
      ? `${profile.title}: ${profile.style}. ${profile.description}`
      : (finding?.summary ?? insight?.summary ?? "Build-up phase observed.");

    const strengths = keepDefined([
      profile ? `Identified style — ${profile.style}` : undefined,
    ]);
    const weaknesses = keepDefined([insight?.summary]);
    const recommendations = keepDefined([insight?.recommendation]);

    return {
      id: "build_up",
      title: "Build-up",
      category: "build_up",
      order: 20,
      summary,
      profiles: profile ? [profile.id] : [],
      strengths,
      weaknesses,
      recommendations,
      metrics: [
        "build_up_success_rate",
        "average_build_up_speed",
        "long_ball_share",
        "short_pass_share",
      ],
      findings: finding ? [finding.id] : [],
      insights: insight ? [insight.id] : [],
    };
  },
});
