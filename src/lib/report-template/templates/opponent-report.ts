import { registerReportTemplate } from "../core/template-registry";
import { assembleDocument } from "../core/template-engine";

// Opponent Report only orders sections and omits missing ones. All
// referenced section ids MUST be produced by the Report Engine.

const SECTIONS = [
  "overview",
  "build_up",
  "defensive",
  "transition",
  "summary",
];

registerReportTemplate({
  id: "opponent_report",
  title: "Opponent Report",
  description: "Pre-match tactical brief on an upcoming opponent.",
  priority: 20,
  supportedScopes: ["opponent"],
  sections: SECTIONS,
  build: (ctx) =>
    assembleDocument({
      templateId: "opponent_report",
      title: "Opponent Report",
      scope: ctx.scope,
      orderedIds: SECTIONS,
      sections: ctx.sections,
      match: ctx.match,
    }),
});
