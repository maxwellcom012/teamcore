import { registerPptxTemplate } from "../core/pptx-registry";
import { assemblePresentation } from "../core/pptx-engine";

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

registerPptxTemplate({
  id: "match_pptx",
  title: "Match PPTX",
  description: "PPTX export of a Match Report.",
  priority: 10,
  supportedReportTemplates: ["match_report"],
  build: (ctx) =>
    assemblePresentation({
      templateId: "match_pptx",
      sourceReportTemplate: ctx.document.template,
      title: ctx.document.title,
      orderedIds: SECTIONS,
      document: ctx.document,
    }),
});
