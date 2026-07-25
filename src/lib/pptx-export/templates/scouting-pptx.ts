import { registerPptxTemplate } from "../core/pptx-registry";
import { assemblePresentation } from "../core/pptx-engine";

const SECTIONS = ["overview"];

registerPptxTemplate({
  id: "scouting_pptx",
  title: "Scouting PPTX",
  description: "PPTX export of a Scouting Report.",
  priority: 60,
  supportedReportTemplates: ["scouting_report"],
  build: (ctx) =>
    assemblePresentation({
      templateId: "scouting_pptx",
      sourceReportTemplate: ctx.document.template,
      title: ctx.document.title,
      orderedIds: SECTIONS,
      document: ctx.document,
    }),
});
