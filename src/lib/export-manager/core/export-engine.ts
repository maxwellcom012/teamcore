// Export Manager — Phase 9A.3
//
// Pure orchestration layer. Consumes only a ReportDocument, discovers
// an exporter through the registry, and returns an abstract
// ExportArtifact. No I/O, no rendering, no binary generation.

import type { ReportDocument } from "@/lib/report-template/core/template-result";
import {
  findExportersForReport,
  getExporter,
} from "./export-registry";
import { buildExportContext } from "./export-context";
import type { ExporterDefinition, ExportFormat } from "./export-types";
import type { ExportArtifact } from "./export-result";

export interface ExportRunOptions {
  exporterId?: string;
  format?: ExportFormat;
}

// Run a specific exporter against a ReportDocument.
export function runExporter(
  exporterId: string,
  document: ReportDocument,
): ExportArtifact {
  const exporter = getExporter(exporterId);
  if (!exporter.supportedReportTemplates.includes(document.template)) {
    throw new Error(
      `Exporter "${exporterId}" does not support report template "${document.template}"`,
    );
  }
  const ctx = buildExportContext(document);
  return exporter.run(ctx);
}

// One-shot convenience — discovers an exporter for the given
// ReportDocument via the registry and runs it. No hardcoded lists,
// no switches.
export function runEngine(
  document: ReportDocument,
  options?: ExportRunOptions,
): ExportArtifact {
  if (options?.exporterId) {
    return runExporter(options.exporterId, document);
  }

  const candidates: ExporterDefinition[] = findExportersForReport(
    document.template,
  );

  const filtered = options?.format
    ? candidates.filter((c) => c.format === options.format)
    : candidates;

  const chosen = filtered[0];
  if (!chosen) {
    throw new Error(
      `No exporter registered for report template "${document.template}"${
        options?.format ? ` and format "${options.format}"` : ""
      }`,
    );
  }
  return runExporter(chosen.id, document);
}
