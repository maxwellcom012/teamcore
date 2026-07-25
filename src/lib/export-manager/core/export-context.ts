// Export Manager — Phase 9A.3
//
// Read-only view over a pre-built ReportDocument. This is the ONLY input
// an exporter ever sees.

import type { ReportDocument } from "@/lib/report-template/core/template-result";
import type { ReportSection } from "@/lib/report/core/report-result";

export interface ExportContext {
  document: ReportDocument;
  sections: readonly ReportSection[];
  sectionMap: ReadonlyMap<string, ReportSection>;

  getSection(id: string): ReportSection | undefined;
  hasSection(id: string): boolean;
}

export function buildExportContext(document: ReportDocument): ExportContext {
  const byId = new Map<string, ReportSection>();
  for (const s of document.sections) byId.set(s.id, s);

  return {
    document,
    sections: document.sections,
    sectionMap: byId,
    getSection: (id) => byId.get(id),
    hasSection: (id) => byId.has(id),
  };
}
