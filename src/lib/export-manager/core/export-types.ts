// Export Manager — Phase 9A.3
//
// Exporter definition contract. An exporter maps a pre-built
// ReportDocument into an abstract ExportArtifact. It does NOT compute,
// NOT rewrite text, NOT touch I/O, NOT integrate with any renderer.

import type { ExportContext } from "./export-context";
import type { ExportArtifact } from "./export-result";

export type ExportFormat = "pdf" | "pptx";

export interface ExporterDefinition {
  id: string;                          // stable exporter id
  title: string;                       // short human label
  description?: string;
  format: ExportFormat;                // logical output format
  mimeType: string;                    // MIME type of the format
  fileExtension: string;               // e.g. "pdf" | "pptx"
  priority?: number;                   // registry sort order; lower first

  // Which report template ids this exporter supports.
  supportedReportTemplates: string[];

  // Assemble an ExportArtifact from the provided context. Pure.
  run: (ctx: ExportContext) => ExportArtifact;
}
