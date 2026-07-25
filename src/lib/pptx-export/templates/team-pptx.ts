import { registerPptxTemplate } from "../core/pptx-registry";
import { assemblePresentation } from "../core/pptx-engine";

const SECTIONS = [
  "overview",
  "build_up",
  "progression",
  "attacking",
  "defensive",
  "transition",
  "summary",
];

registerPptxTemplate({
  id: "team_pptx",
  title: "Team PPTX",
  description: "PPTX export of a Team Report.",
  priority: 20,
  supportedReportTemplates: ["team_report"],
  build: (ctx) =>
    assemblePresentation({
      templateId: "team_pptx",
      sourceReportTemplate: ctx.document.template,
      title: ctx.document.title,
      orderedIds: SECTIONS,
      document: ctx.document,
    }),
});
