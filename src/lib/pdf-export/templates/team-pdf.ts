import { registerPdfTemplate } from "../core/pdf-registry";
import { assemblePdfDocument } from "../core/pdf-engine";

const SECTIONS = [
  "overview",
  "build_up",
  "progression",
  "attacking",
  "defensive",
  "transition",
  "summary",
];

registerPdfTemplate({
  id: "team_pdf",
  title: "Team PDF",
  description: "PDF export of a Team Report.",
  priority: 20,
  supportedReportTemplates: ["team_report"],
  build: (ctx) =>
    assemblePdfDocument({
      templateId: "team_pdf",
      sourceReportTemplate: ctx.document.template,
      title: ctx.document.title,
      orderedIds: SECTIONS,
      document: ctx.document,
    }),
});
