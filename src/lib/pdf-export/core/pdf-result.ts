// PDF Export Engine — Phase 9A.1
//
// Output contract. Abstract PDF document model. No library-specific types.

import type { PdfBlock } from "./pdf-types";

export interface PdfDocumentMetadata {
  title: string;
  subject?: string;
  author?: string;
  keywords?: string[];
  createdAt: string; // ISO timestamp
  [key: string]: unknown;
}

export interface PdfDocumentDefinition {
  id: string;                              // stable document id
  template: string;                        // pdf template id used
  sourceReportTemplate: string;            // report template id
  metadata: PdfDocumentMetadata;
  blocks: PdfBlock[];
}
