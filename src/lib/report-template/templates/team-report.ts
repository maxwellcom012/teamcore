import { registerReportTemplate } from "../core/template-registry";
import { assembleDocument } from "../core/template-engine";

const SECTIONS = [
  "overview",
  "build_up",
  "progression",
  "attacking",
  "defensive",
  "transition",
  "summary",
];

registerReportTemplate({
  id: "team_report",
  title: "Team Report",
  description: "Multi-match team identity report.",
  priority: 30,
  supportedScopes: ["team"],
  sections: SECTIONS,
  build: (ctx) =>
    assembleDocument({
      templateId: "team_report",
      title: "Team Report",
      scope: ctx.scope,
      orderedIds: SECTIONS,
      sections: ctx.sections,
      match: ctx.match,
    }),
});
