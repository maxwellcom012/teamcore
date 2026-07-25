// PDF Export Engine — Phase 9A.1
//
// Sits above the Report Template Engine. Consumes only a ReportDocument
// and produces a PdfDocumentDefinition. Pure, deterministic, no I/O,
// no PDF library, no UI.

import type { ReportDocument } from "@/lib/report-template/core/template-result";
import type { ReportSection } from "@/lib/report/core/report-result";
import {
  findPdfTemplatesForReport,
  getPdfTemplate,
} from "./pdf-registry";
import { buildPdfContext } from "./pdf-context";
import type {
  PdfBlock,
  PdfSectionBlock,
  PdfTemplateDefinition,
} from "./pdf-types";
import type {
  PdfDocumentDefinition,
  PdfDocumentMetadata,
} from "./pdf-result";

export interface PdfRunOptions {
  metadata?: Partial<PdfDocumentMetadata>;
}

// Shared helper — pdf templates use this to render a ReportSection into
// a canonical PdfSectionBlock without duplicating boilerplate. Templates
// decide only which sections to include and in what order.
export function sectionToBlock(section: ReportSection): PdfSectionBlock {
  const blocks: PdfBlock[] = [];

  if (section.summary) {
    blocks.push({ type: "paragraph", text: section.summary });
  }

  if (section.strengths.length > 0) {
    blocks.push({ type: "heading", level: 3, text: "Strengths" });
    blocks.push({ type: "list", ordered: false, items: [...section.strengths] });
  }

  if (section.weaknesses.length > 0) {
    blocks.push({ type: "heading", level: 3, text: "Weaknesses" });
    blocks.push({ type: "list", ordered: false, items: [...section.weaknesses] });
  }

  if (section.recommendations.length > 0) {
    blocks.push({ type: "heading", level: 3, text: "Recommendations" });
    blocks.push({
      type: "list",
      ordered: true,
      items: [...section.recommendations],
    });
  }

  return {
    type: "section",
    id: section.id,
    title: section.title,
    blocks,
  };
}

// Shared helper — assemble a canonical PdfDocumentDefinition. Templates
// pass only the ordered section ids; the helper handles omission, ToC,
// and metadata assembly.
export function assemblePdfDocument(input: {
  templateId: string;
  sourceReportTemplate: string;
  title: string;
  orderedIds: string[];
  document: ReportDocument;
  metadata?: Partial<PdfDocumentMetadata>;
}): PdfDocumentDefinition {
  const sectionMap = new Map<string, ReportSection>();
  for (const s of input.document.sections) sectionMap.set(s.id, s);

  const blocks: PdfBlock[] = [];
  blocks.push({ type: "heading", level: 1, text: input.title });
  blocks.push({ type: "spacer", size: "md" });

  const tocEntries = input.orderedIds
    .map((id, idx) => {
      const s = sectionMap.get(id);
      if (!s) return null;
      return { id: s.id, title: s.title, order: idx + 1 };
    })
    .filter((e): e is { id: string; title: string; order: number } => e !== null);

  if (tocEntries.length > 0) {
    blocks.push({
      type: "table-of-contents",
      title: "Contents",
      entries: tocEntries,
    });
    blocks.push({ type: "page-break" });
  }

  for (const id of input.orderedIds) {
    const s = sectionMap.get(id);
    if (!s) continue;
    blocks.push(sectionToBlock(s));
    blocks.push({ type: "spacer", size: "lg" });
  }

  const metadata: PdfDocumentMetadata = {
    title: input.title,
    createdAt: new Date().toISOString(),
    ...(input.metadata ?? {}),
  };

  return {
    id: input.templateId,
    template: input.templateId,
    sourceReportTemplate: input.sourceReportTemplate,
    metadata,
    blocks,
  };
}

// Run a specific pdf template against a ReportDocument.
export function runPdfTemplate(
  templateId: string,
  document: ReportDocument,
): PdfDocumentDefinition {
  const template = getPdfTemplate(templateId);
  if (!template.supportedReportTemplates.includes(document.template)) {
    throw new Error(
      `PDF template "${templateId}" does not support report template "${document.template}"`,
    );
  }
  const ctx = buildPdfContext(document);
  return template.build(ctx);
}

// One-shot convenience — discovers the first pdf template for the given
// ReportDocument via the registry and runs it. No hardcoded lists.
export function runEngine(
  document: ReportDocument,
  options?: { templateId?: string } & PdfRunOptions,
): PdfDocumentDefinition {
  if (options?.templateId) {
    return runPdfTemplate(options.templateId, document);
  }
  const candidates: PdfTemplateDefinition[] = findPdfTemplatesForReport(
    document.template,
  );
  const chosen = candidates[0];
  if (!chosen) {
    throw new Error(
      `No PDF template registered for report template "${document.template}"`,
    );
  }
  return runPdfTemplate(chosen.id, document);
}
