import { registerExporter } from "../core/export-registry";
import type { ExportArtifact } from "../core/export-result";
import {
  runEngine as runPptxEngine,
  findPptxTemplatesForReport,
} from "@/lib/pptx-export/core";
import "@/lib/pptx-export/templates";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    || "report";
}

registerExporter({
  id: "pptx_exporter",
  title: "PPTX Exporter",
  description: "Produces an abstract PowerPoint presentation definition.",
  format: "pptx",
  mimeType:
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  fileExtension: "pptx",
  priority: 20,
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
    const pptxDoc = runPptxEngine(doc);
    const _templates = findPptxTemplatesForReport(doc.template);
    void _templates;

    return {
      exporterId: "pptx_exporter",
      format: "pptx",
      filename: `${slugify(doc.title)}.pptx`,
      mimeType:
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      document: pptxDoc,
      metadata: {
        title: doc.title,
        createdAt: new Date().toISOString(),
        sourceReportTemplate: doc.template,
      },
    };
  },
});
