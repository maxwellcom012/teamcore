import { registerPdfTemplate } from "../core/pdf-registry";
import { assemblePdfDocument } from "../core/pdf-engine";

const SECTIONS = ["overview"];

registerPdfTemplate({
  id: "training_pdf",
  title: "Training PDF",
  description: "PDF export of a Training Report.",
  priority: 50,
  supportedReportTemplates: ["training_report"],
  build: (ctx) =>
    assemblePdfDocument({
      templateId: "training_pdf",
      sourceReportTemplate: ctx.document.template,
      title: ctx.document.title,
      orderedIds: SECTIONS,
      document: ctx.document,
    }),
});
