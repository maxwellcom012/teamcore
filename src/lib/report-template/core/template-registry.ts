// Plugin registry for report templates. Template modules self-register at
// import time. The engine has zero knowledge of specific templates.

import type { ReportTemplateDefinition } from "./template-types";

const registry = new Map<string, ReportTemplateDefinition>();

export function registerReportTemplate(template: ReportTemplateDefinition): void {
  if (registry.has(template.id)) {
    throw new Error(`Report template already registered: ${template.id}`);
  }
  registry.set(template.id, template);
}

export function getReportTemplate(id: string): ReportTemplateDefinition {
  const t = registry.get(id);
  if (!t) throw new Error(`Unknown report template: ${id}`);
  return t;
}

export function hasReportTemplate(id: string): boolean {
  return registry.has(id);
}

export function listReportTemplates(): ReportTemplateDefinition[] {
  return Array.from(registry.values()).sort(
    (a, b) => (a.priority ?? 100) - (b.priority ?? 100),
  );
}

// Test-only.
export function __clearReportTemplateRegistryForTests(): void {
  registry.clear();
}
