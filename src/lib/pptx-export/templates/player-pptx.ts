import { registerPptxTemplate } from "../core/pptx-registry";
import { assemblePresentation } from "../core/pptx-engine";

const SECTIONS = ["overview", "summary"];

registerPptxTemplate({
  id: "player_pptx",
  title: "Player PPTX",
  description: "PPTX export of a Player Report.",
  priority: 40,
  supportedReportTemplates: ["player_report"],
  build: (ctx) =>
    assemblePresentation({
      templateId: "player_pptx",
      sourceReportTemplate: ctx.document.template,
      title: ctx.document.title,
      orderedIds: SECTIONS,
      document: ctx.document,
    }),
});
