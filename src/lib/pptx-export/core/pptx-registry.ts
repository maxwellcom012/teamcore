// Plugin registry for PPTX templates. Template modules self-register at
// import time. The engine has zero knowledge of specific templates.

import type { PptxTemplateDefinition } from "./pptx-types";

const registry = new Map<string, PptxTemplateDefinition>();

export function registerPptxTemplate(template: PptxTemplateDefinition): void {
  if (registry.has(template.id)) {
    throw new Error(`PPTX template already registered: ${template.id}`);
  }
  registry.set(template.id, template);
}

export function getPptxTemplate(id: string): PptxTemplateDefinition {
  const t = registry.get(id);
  if (!t) throw new Error(`Unknown PPTX template: ${id}`);
  return t;
}

export function hasPptxTemplate(id: string): boolean {
  return registry.has(id);
}

export function listPptxTemplates(): PptxTemplateDefinition[] {
  return Array.from(registry.values()).sort(
    (a, b) => (a.priority ?? 100) - (b.priority ?? 100),
  );
}

// Discover templates that support a given report template id.
export function findPptxTemplatesForReport(
  reportTemplateId: string,
): PptxTemplateDefinition[] {
  return listPptxTemplates().filter((t) =>
    t.supportedReportTemplates.includes(reportTemplateId),
  );
}

// Test-only.
export function __clearPptxRegistryForTests(): void {
  registry.clear();
}
