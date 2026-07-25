import { registerPdfTemplate } from "../core/pdf-registry";
import { assemblePdfDocument } from "../core/pdf-engine";

const SECTIONS = [
  "overview",
  "build_up",
  "defensive",
  "transition",
  "summary",
];

registerPdfTemplate({
  id: "opponent_pdf",
  title: "Opponent PDF",
  description: "PDF export of an Opponent Report.",
  priority: 30,
  supportedReportTemplates: ["opponent_report"],
  build: (ctx) =>
    assemblePdfDocument({
      templateId: "opponent_pdf",
      sourceReportTemplate: ctx.document.template,
      title: ctx.document.title,
      orderedIds: SECTIONS,
      document: ctx.document,
    }),
});
