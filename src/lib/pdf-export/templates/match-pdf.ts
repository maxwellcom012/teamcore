import { registerPdfTemplate } from "../core/pdf-registry";
import { assemblePdfDocument } from "../core/pdf-engine";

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

registerPdfTemplate({
  id: "match_pdf",
  title: "Match PDF",
  description: "PDF export of a Match Report.",
  priority: 10,
  supportedReportTemplates: ["match_report"],
  build: (ctx) =>
    assemblePdfDocument({
      templateId: "match_pdf",
      sourceReportTemplate: ctx.document.template,
      title: ctx.document.title,
      orderedIds: SECTIONS,
      document: ctx.document,
    }),
});
