import { registerReportTemplate } from "../core/template-registry";
import { assembleDocument } from "../core/template-engine";

// Scouting Report only orders sections and omits missing ones. Any
// strengths / weaknesses / playing_style / recommendations sections must
// be produced upstream by the Report Engine; the template never inspects
// ReportSection internals.

const SECTIONS = [
  "overview",
  "strengths",
  "weaknesses",
  "playing_style",
  "recommendations",
];

registerReportTemplate({
  id: "scouting_report",
  title: "Scouting Report",
  description: "Player or team scouting brief.",
  priority: 60,
  supportedScopes: ["scouting"],
  sections: SECTIONS,
  build: (ctx) =>
    assembleDocument({
      templateId: "scouting_report",
      title: "Scouting Report",
      scope: ctx.scope,
      orderedIds: SECTIONS,
      sections: ctx.sections,
      match: ctx.match,
    }),
});
