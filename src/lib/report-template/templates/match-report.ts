import { registerReportTemplate } from "../core/template-registry";
import { assembleDocument } from "../core/template-engine";

const SECTIONS = [
  "overview",
  "build_up",
  "progression",
  "attacking",
  "defensive",
  "transition",
  "set_pieces",
  "summary",
];

registerReportTemplate({
  id: "match_report",
  title: "Match Report",
  description: "Full tactical breakdown of a single match.",
  priority: 10,
  supportedScopes: ["match"],
  sections: SECTIONS,
  build: (ctx) =>
    assembleDocument({
      templateId: "match_report",
      title: "Match Report",
      scope: ctx.scope,
      orderedIds: SECTIONS,
      sections: ctx.sections,
      match: ctx.match,
    }),
});
