import { registerPptxTemplate } from "../core/pptx-registry";
import { assemblePresentation } from "../core/pptx-engine";

const SECTIONS = ["overview"];

registerPptxTemplate({
  id: "training_pptx",
  title: "Training PPTX",
  description: "PPTX export of a Training Report.",
  priority: 50,
  supportedReportTemplates: ["training_report"],
  build: (ctx) =>
    assemblePresentation({
      templateId: "training_pptx",
      sourceReportTemplate: ctx.document.template,
      title: ctx.document.title,
      orderedIds: SECTIONS,
      document: ctx.document,
    }),
});
