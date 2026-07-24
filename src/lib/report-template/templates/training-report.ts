import { registerReportTemplate } from "../core/template-registry";
import { assembleDocument } from "../core/template-engine";

// Training Report reuses existing sections as reusable slots. Missing
// sections are silently omitted per the template contract.

const SECTIONS = [
  "overview",
  "training_objectives", // optional upstream section
  "key_findings",        // optional upstream section
  "recommendations",     // optional upstream section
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
