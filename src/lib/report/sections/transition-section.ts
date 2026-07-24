import { registerReportSection } from "../core/report-registry";
import { keepDefined } from "./_utils";

registerReportSection({
  id: "transition",
  title: "Transition",
  category: "transition",
  order: 60,
  priority: 60,
  requiresProfiles: ["transition.profile"],
  requiresInsights: ["transition.insight"],
  requiresFindings: ["transition_style"],
  requiresMetrics: [
    "counter_attack_frequency",
    "transition_speed",
    "direct_regain_share",
    "counter_press_success",
  ],
  evaluate: (ctx) => {
    const profile = ctx.getProfile("transition.profile");
    const insight = ctx.getInsight("transition.insight");
    const finding = ctx.getFinding("transition_style");
    if (!profile && !insight && !finding) return null;

    const summary = profile
      ? `${profile.title}: ${profile.style}. ${profile.description}`
      : (finding?.summary ?? insight?.summary ?? "Transition phase observed.");

    return {
      id: "transition",
      title: "Transition",
      category: "transition",
      order: 60,
      summary,
      profiles: profile ? [profile.id] : [],
      strengths: keepDefined([profile ? `Identified style — ${profile.style}` : undefined]),
      weaknesses: keepDefined([insight?.summary]),
      recommendations: keepDefined([insight?.recommendation]),
      metrics: [
        "counter_attack_frequency",
        "transition_speed",
        "direct_regain_share",
        "counter_press_success",
      ],
      findings: finding ? [finding.id] : [],
      insights: insight ? [insight.id] : [],
    };
  },
});
