import { registerPdfTemplate } from "../core/pdf-registry";
import { assemblePdfDocument } from "../core/pdf-engine";

const SECTIONS = ["overview"];

registerPdfTemplate({
  id: "scouting_pdf",
  title: "Scouting PDF",
  description: "PDF export of a Scouting Report.",
  priority: 60,
  supportedReportTemplates: ["scouting_report"],
  build: (ctx) =>
    assemblePdfDocument({
      templateId: "scouting_pdf",
      sourceReportTemplate: ctx.document.template,
      title: ctx.document.title,
      orderedIds: SECTIONS,
      document: ctx.document,
    }),
});
