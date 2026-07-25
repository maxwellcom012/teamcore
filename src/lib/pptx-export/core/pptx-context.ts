// PPTX Export Engine — Phase 9A.2
//
// Read-only view over a pre-built ReportDocument. This is the ONLY input
// a pptx template ever sees.

import type { ReportDocument } from "@/lib/report-template/core/template-result";
import type { ReportSection } from "@/lib/report/core/report-result";

export interface PptxContext {
  document: ReportDocument;
  sections: readonly ReportSection[];
  sectionMap: ReadonlyMap<string, ReportSection>;

  getSection(id: string): ReportSection | undefined;
  hasSection(id: string): boolean;
}

export function buildPptxContext(document: ReportDocument): PptxContext {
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
