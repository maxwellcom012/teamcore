import { registerExporter } from "../core/export-registry";
import type { ExportArtifact } from "../core/export-result";
import { runEngine as runPdfEngine, findPdfTemplatesForReport } from "@/lib/pdf-export/core";
import "@/lib/pdf-export/templates";

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "report"
  );
}

registerExporter({
  id: "pdf_exporter",
  title: "PDF Exporter",
  description: "Produces an abstract PDF document definition.",
  format: "pdf",
  mimeType: "application/pdf",
  fileExtension: "pdf",
  priority: 10,
  // Any report template with a registered pdf template is supported.
  // Kept static per contract; the pdf engine enforces per-template
  // compatibility at run time.
  supportedReportTemplates: [
    "match_report",
    "team_report",
    "opponent_report",
    "player_report",
    "training_report",
    "scouting_report",
  ],
  run: (ctx): ExportArtifact => {
    const doc = ctx.document;
    const pdfDoc = runPdfEngine(doc);
    // Ensure a template is discoverable; keeps behaviour consistent with
    // the pdf engine's own registry.
    const _templates = findPdfTemplatesForReport(doc.template);
    void _templates;

    return {
      exporterId: "pdf_exporter",
      format: "pdf",
      filename: `${slugify(doc.title)}.pdf`,
      mimeType: "application/pdf",
      document: pdfDoc,
      metadata: {
        title: doc.title,
        createdAt: new Date().toISOString(),
        sourceReportTemplate: doc.template,
      },
    };
  },
});
