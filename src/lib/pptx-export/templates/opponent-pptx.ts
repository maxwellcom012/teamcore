import { registerPptxTemplate } from "../core/pptx-registry";
import { assemblePresentation } from "../core/pptx-engine";

const SECTIONS = [
  "overview",
  "build_up",
  "defensive",
  "transition",
  "summary",
];

registerPptxTemplate({
  id: "opponent_pptx",
  title: "Opponent PPTX",
  description: "PPTX export of an Opponent Report.",
  priority: 30,
  supportedReportTemplates: ["opponent_report"],
  build: (ctx) =>
    assemblePresentation({
      templateId: "opponent_pptx",
      sourceReportTemplate: ctx.document.template,
      title: ctx.document.title,
      orderedIds: SECTIONS,
      document: ctx.document,
    }),
});
