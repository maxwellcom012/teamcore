import { registerReportTemplate } from "../core/template-registry";
import { assembleDocument } from "../core/template-engine";

// Opponent Report reuses existing sections in a bespoke order and adds
// two virtual sections ("strengths", "weaknesses") that reuse the
// summary section's already-aggregated bullet lists WITHOUT modifying,
// rewriting, or recomputing anything.

const SECTIONS = [
  "overview",
  "build_up",
  "defensive",
  "transition",
  "strengths",   // virtual — derived from summary section only
  "weaknesses",  // virtual — derived from summary section only
  "summary",
];

registerReportTemplate({
  id: "opponent_report",
  title: "Opponent Report",
  description: "Pre-match tactical brief on an upcoming opponent.",
  priority: 20,
  supportedScopes: ["opponent"],
  sections: SECTIONS,
  build: (ctx) => {
    const summary = ctx.getSection("summary");

    // Build virtual sections purely by copying summary output. No text
    // rewriting, no new sentences, no calculations.
    const strengthsSection = summary && summary.strengths.length > 0
      ? {
          id: "strengths",
          title: "Strengths",
          category: "overview" as const,
          order: 40,
          summary: "Opponent strengths surfaced by the report engine.",
          profiles: summary.profiles,
          strengths: summary.strengths,
          weaknesses: [],
          recommendations: [],
          metrics: summary.metrics,
          findings: summary.findings,
          insights: summary.insights,
        }
      : undefined;

    const weaknessesSection = summary && summary.weaknesses.length > 0
      ? {
          id: "weaknesses",
          title: "Weaknesses",
          category: "overview" as const,
          order: 50,
          summary: "Opponent weaknesses surfaced by the report engine.",
          profiles: summary.profiles,
          strengths: [],
          weaknesses: summary.weaknesses,
          recommendations: summary.recommendations,
          metrics: summary.metrics,
          findings: summary.findings,
          insights: summary.insights,
        }
      : undefined;

    // Compose a per-run map that includes any virtual sections without
    // mutating the shared context map.
    const merged = new Map(ctx.sections);
    if (strengthsSection) merged.set(strengthsSection.id, strengthsSection);
    if (weaknessesSection) merged.set(weaknessesSection.id, weaknessesSection);

    return assembleDocument({
      templateId: "opponent_report",
      title: "Opponent Report",
      scope: ctx.scope,
      orderedIds: SECTIONS,
      sections: merged,
      match: ctx.match,
    });
  },
});
