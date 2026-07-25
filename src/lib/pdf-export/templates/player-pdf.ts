import { registerPdfTemplate } from "../core/pdf-registry";
import { assemblePdfDocument } from "../core/pdf-engine";

const SECTIONS = ["overview", "summary"];

registerPdfTemplate({
  id: "player_pdf",
  title: "Player PDF",
  description: "PDF export of a Player Report.",
  priority: 40,
  supportedReportTemplates: ["player_report"],
  build: (ctx) =>
    assemblePdfDocument({
      templateId: "player_pdf",
      sourceReportTemplate: ctx.document.template,
      title: ctx.document.title,
      orderedIds: SECTIONS,
      document: ctx.document,
    }),
});
