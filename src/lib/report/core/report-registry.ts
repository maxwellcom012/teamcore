// Plugin registry for report sections. Section modules self-register at
// import time. The engine has zero knowledge of specific sections.

import type { ReportSectionDefinition } from "./report-types";

const registry = new Map<string, ReportSectionDefinition>();

export function registerReportSection(section: ReportSectionDefinition): void {
  if (registry.has(section.id)) {
    throw new Error(`Report section already registered: ${section.id}`);
  }
  registry.set(section.id, section);
}

export function getReportSection(id: string): ReportSectionDefinition {
  const s = registry.get(id);
  if (!s) throw new Error(`Unknown report section: ${id}`);
  return s;
}

export function hasReportSection(id: string): boolean {
  return registry.has(id);
}

export function listReportSections(): ReportSectionDefinition[] {
  return Array.from(registry.values()).sort(
    (a, b) => (a.priority ?? 100) - (b.priority ?? 100),
  );
}

// Test-only.
export function __clearReportRegistryForTests(): void {
  registry.clear();
}
