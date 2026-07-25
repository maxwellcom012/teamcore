// PDF Export Engine — Phase 9A.1
//
// Template definition contract. Templates map a pre-built ReportDocument
// into a PdfDocumentDefinition. They do NOT compute anything, NOT rewrite
// text, NOT integrate with any PDF library.

import type { PdfContext } from "./pdf-context";
import type { PdfDocumentDefinition } from "./pdf-result";

export type PdfBlockType =
  | "heading"
  | "paragraph"
  | "list"
  | "table-of-contents"
  | "section"
  | "spacer"
  | "page-break";

export interface PdfHeadingBlock {
  type: "heading";
  level: 1 | 2 | 3 | 4;
  text: string;
}

export interface PdfParagraphBlock {
  type: "paragraph";
  text: string;
}

export interface PdfListBlock {
  type: "list";
  ordered: boolean;
  items: string[];
}

export interface PdfTableOfContentsBlock {
  type: "table-of-contents";
  title: string;
  entries: { id: string; title: string; order: number }[];
}

export interface PdfSectionBlock {
  type: "section";
  id: string;
  title: string;
  blocks: PdfBlock[];
}

export interface PdfSpacerBlock {
  type: "spacer";
  size: "sm" | "md" | "lg";
}

export interface PdfPageBreakBlock {
  type: "page-break";
}

export type PdfBlock =
  | PdfHeadingBlock
  | PdfParagraphBlock
  | PdfListBlock
  | PdfTableOfContentsBlock
  | PdfSectionBlock
  | PdfSpacerBlock
  | PdfPageBreakBlock;

export interface PdfTemplateDefinition {
  id: string;                          // stable template id
  title: string;                       // short human label
  description?: string;
  priority?: number;                   // registry sort order; lower first

  // Which report template ids this pdf template supports.
  supportedReportTemplates: string[];

  // Assemble a PDF document definition from the provided context. Pure.
  build: (ctx: PdfContext) => PdfDocumentDefinition;
}
