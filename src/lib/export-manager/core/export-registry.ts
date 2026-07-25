// Plugin registry for exporters. Exporter modules self-register at
// import time. The engine has zero knowledge of specific exporters.

import type { ExporterDefinition, ExportFormat } from "./export-types";

const registry = new Map<string, ExporterDefinition>();

export function registerExporter(exporter: ExporterDefinition): void {
  if (registry.has(exporter.id)) {
    throw new Error(`Exporter already registered: ${exporter.id}`);
  }
  registry.set(exporter.id, exporter);
}

export function getExporter(id: string): ExporterDefinition {
  const e = registry.get(id);
  if (!e) throw new Error(`Unknown exporter: ${id}`);
  return e;
}

export function hasExporter(id: string): boolean {
  return registry.has(id);
}

export function listExporters(): ExporterDefinition[] {
  return Array.from(registry.values()).sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100));
}

// Discover exporters that support a given report template id.
export function findExportersForReport(reportTemplateId: string): ExporterDefinition[] {
  return listExporters().filter((e) => e.supportedReportTemplates.includes(reportTemplateId));
}

// Discover exporters by logical format.
export function findExportersByFormat(format: ExportFormat): ExporterDefinition[] {
  return listExporters().filter((e) => e.format === format);
}

// Test-only.
export function __clearExportRegistryForTests(): void {
  registry.clear();
}

// Self-registration: ensure built-in exporters are registered regardless of
// which import path reaches this module (barrel vs deep alias). Mirrors the
// Report Template Engine fix. Placed at the bottom so registry exports are
// initialized before exporter modules call registerExporter().
import "../exporters";
