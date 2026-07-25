// Plugin registry for PDF templates. Template modules self-register at
// import time. The engine has zero knowledge of specific templates.

import type { PdfTemplateDefinition } from "./pdf-types";

const registry = new Map<string, PdfTemplateDefinition>();

export function registerPdfTemplate(template: PdfTemplateDefinition): void {
  if (registry.has(template.id)) {
    throw new Error(`PDF template already registered: ${template.id}`);
  }
  registry.set(template.id, template);
}

export function getPdfTemplate(id: string): PdfTemplateDefinition {
  const t = registry.get(id);
  if (!t) throw new Error(`Unknown PDF template: ${id}`);
  return t;
}

export function hasPdfTemplate(id: string): boolean {
  return registry.has(id);
}

export function listPdfTemplates(): PdfTemplateDefinition[] {
  return Array.from(registry.values()).sort(
    (a, b) => (a.priority ?? 100) - (b.priority ?? 100),
  );
}

// Discover templates that support a given report template id.
export function findPdfTemplatesForReport(
  reportTemplateId: string,
): PdfTemplateDefinition[] {
  return listPdfTemplates().filter((t) =>
    t.supportedReportTemplates.includes(reportTemplateId),
  );
}

// Test-only.
export function __clearPdfRegistryForTests(): void {
  registry.clear();
}
