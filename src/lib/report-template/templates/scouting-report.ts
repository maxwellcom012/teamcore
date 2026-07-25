import { registerReportTemplate } from "../core/template-registry";
import { assembleDocument } from "../core/template-engine";

// Scouting Report references only sections produced by the Report Engine.

const SECTIONS = [
  "overview",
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
