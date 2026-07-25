// PPTX Export Engine — Phase 9A.2
//
// Template definition contract. Templates map a pre-built ReportDocument
// into a PresentationDefinition. They do NOT compute anything, do NOT
// rewrite text, do NOT integrate with any PowerPoint library.

import type { PptxContext } from "./pptx-context";
import type { PresentationDefinition } from "./pptx-result";

export type PptxBlockType =
  | "title"
  | "subtitle"
  | "paragraph"
  | "bullet-list"
  | "table"
  | "image-placeholder"
  | "chart-placeholder"
  | "section-reference";

export interface PptxTitleBlock {
  type: "title";
  text: string;
}

export interface PptxSubtitleBlock {
  type: "subtitle";
  text: string;
}

export interface PptxParagraphBlock {
  type: "paragraph";
  text: string;
}

export interface PptxBulletListBlock {
  type: "bullet-list";
  ordered: boolean;
  items: string[];
}

export interface PptxTableBlock {
  type: "table";
  headers: string[];
  rows: string[][];
}

export interface PptxImagePlaceholderBlock {
  type: "image-placeholder";
  id: string;
  caption?: string;
}

export interface PptxChartPlaceholderBlock {
  type: "chart-placeholder";
  id: string;
  caption?: string;
}

export interface PptxSectionReferenceBlock {
  type: "section-reference";
  sectionId: string;
  title: string;
}

export type SlideBlock =
  | PptxTitleBlock
  | PptxSubtitleBlock
  | PptxParagraphBlock
  | PptxBulletListBlock
  | PptxTableBlock
  | PptxImagePlaceholderBlock
  | PptxChartPlaceholderBlock
  | PptxSectionReferenceBlock;

export type SlideLayout =
  | "title"
  | "section-header"
  | "content"
  | "two-column"
  | "table-of-contents"
  | "closing";

export interface SlideDefinition {
  id: string;
  layout: SlideLayout;
  title?: string;
  blocks: SlideBlock[];
}

export interface PptxTemplateDefinition {
  id: string;                          // stable template id
  title: string;                       // short human label
  description?: string;
  priority?: number;                   // registry sort order; lower first

  // Which report template ids this pptx template supports.
  supportedReportTemplates: string[];

  // Assemble a presentation definition from the provided context. Pure.
  build: (ctx: PptxContext) => PresentationDefinition;
}
