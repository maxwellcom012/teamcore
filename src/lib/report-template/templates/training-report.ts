import { registerReportTemplate } from "../core/template-registry";
import { assembleDocument } from "../core/template-engine";

// Training Report references only sections produced by the Report Engine.

const SECTIONS = [
  "overview",
];

registerReportTemplate({
  id: "training_report",
  title: "Training Report",
  description: "Training session tactical debrief.",
  priority: 50,
  supportedScopes: ["training"],
  sections: SECTIONS,
  build: (ctx) =>
    assembleDocument({
      templateId: "training_report",
      title: "Training Report",
      scope: ctx.scope,
      orderedIds: SECTIONS,
      sections: ctx.sections,
      match: ctx.match,
    }),
});
