// PPTX Export Engine — Phase 9A.2
//
// Output contract. Abstract presentation model. No library-specific types.

import type { SlideDefinition } from "./pptx-types";

export interface PresentationMetadata {
  title: string;
  subject?: string;
  author?: string;
  keywords?: string[];
  createdAt: string; // ISO timestamp
  [key: string]: unknown;
}

export interface PresentationDefinition {
  id: string;                              // stable presentation id
  template: string;                        // pptx template id used
  sourceReportTemplate: string;            // report template id
  metadata: PresentationMetadata;
  slides: SlideDefinition[];
}
