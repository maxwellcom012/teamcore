import { registerReportTemplate } from "../core/template-registry";
import { assembleDocument } from "../core/template-engine";

// Scouting Report reuses the aggregated Summary section to expose
// strengths / weaknesses / recommendations without recomputing anything.

const SECTIONS = [
  "overview",
  "strengths",       // virtual — derived from summary section only
  "weaknesses",      // virtual — derived from summary section only
  "playing_style",   // virtual — derived from summary section only
  "recommendations", // virtual — derived from summary section only
];

registerReportTemplate({
  id: "scouting_report",
  title: "Scouting Report",
  description: "Player or team scouting brief.",
  priority: 60,
  supportedScopes: ["scouting"],
  sections: SECTIONS,
  build: (ctx) => {
    const summary = ctx.getSection("summary");
    const merged = new Map(ctx.sections);

    if (summary) {
      if (summary.strengths.length > 0) {
        merged.set("strengths", {
          id: "strengths",
          title: "Strengths",
          category: "overview",
          order: 20,
          summary: "Strengths surfaced by the report engine.",
          profiles: summary.profiles,
          strengths: summary.strengths,
          weaknesses: [],
          recommendations: [],
          metrics: summary.metrics,
          findings: summary.findings,
          insights: summary.insights,
        });
      }
      if (summary.weaknesses.length > 0) {
        merged.set("weaknesses", {
          id: "weaknesses",
          title: "Weaknesses",
          category: "overview",
          order: 30,
          summary: "Weaknesses surfaced by the report engine.",
          profiles: summary.profiles,
          strengths: [],
          weaknesses: summary.weaknesses,
          recommendations: [],
          metrics: summary.metrics,
          findings: summary.findings,
          insights: summary.insights,
        });
      }
      if (summary.profiles.length > 0) {
        merged.set("playing_style", {
          id: "playing_style",
          title: "Playing Style",
          category: "overview",
          order: 40,
          summary: summary.summary,
          profiles: summary.profiles,
          strengths: [],
          weaknesses: [],
          recommendations: [],
          metrics: [],
          findings: [],
          insights: [],
        });
      }
      if (summary.recommendations.length > 0) {
        merged.set("recommendations", {
          id: "recommendations",
          title: "Recommendations",
          category: "overview",
          order: 50,
          summary: "Recommendations aggregated from all sections.",
          profiles: summary.profiles,
          strengths: [],
          weaknesses: [],
          recommendations: summary.recommendations,
          metrics: summary.metrics,
          findings: summary.findings,
          insights: summary.insights,
        });
      }
    }

    return assembleDocument({
      templateId: "scouting_report",
      title: "Scouting Report",
      scope: ctx.scope,
      orderedIds: SECTIONS,
      sections: merged,
      match: ctx.match,
    });
  },
});
