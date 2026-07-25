// Export Manager — Phase 9A.3
//
// Output contract. Abstract export artifact. No renderer-specific types
// and no binary payloads.

import type { ExportFormat } from "./export-types";

export interface ExportArtifactMetadata {
  title: string;
  createdAt: string; // ISO timestamp
  sourceReportTemplate: string;
  [key: string]: unknown;
}

export interface ExportArtifact {
  exporterId: string;
  format: ExportFormat;
  filename: string;
  mimeType: string;
  // Abstract payload produced by the underlying engine (e.g. a
  // PdfDocumentDefinition or a PresentationDefinition). Kept opaque so
  // the Export Manager stays agnostic of how each format is modelled.
  document: unknown;
  metadata: ExportArtifactMetadata;
}
