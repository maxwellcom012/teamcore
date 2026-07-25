// Plugin registry for exporters. Exporter modules self-register at
// import time. The engine has zero knowledge of specific exporters.
//
// Self-registration: the trailing `import "../exporters"` guarantees that
// loading this module through ANY import path (barrel or deep alias) also
// evaluates the built-in exporter modules, which call `registerExporter`
// on import. Mirrors the Report Template Engine pattern.
//
// The registry Map is exposed through a lazy getter (`getRegistry`) rather
// than a module-scope `const`. ESM hoists the side-effect `import` above
// local declarations, so exporters would otherwise hit a TDZ error
// ("Cannot access 'registry' before initialization") when they call
// `registerExporter` during their own module evaluation. The lazy getter
// side-steps that ordering constraint without changing any contract.

import type { ExporterDefinition, ExportFormat } from "./export-types";

let _registry: Map<string, ExporterDefinition> | null = null;
function getRegistry(): Map<string, ExporterDefinition> {
  if (_registry === null) _registry = new Map<string, ExporterDefinition>();
  return _registry;
}

export function registerExporter(exporter: ExporterDefinition): void {
  const registry = getRegistry();
  if (registry.has(exporter.id)) {
    throw new Error(`Exporter already registered: ${exporter.id}`);
  }
  registry.set(exporter.id, exporter);
}

export function getExporter(id: string): ExporterDefinition {
  const e = getRegistry().get(id);
  if (!e) throw new Error(`Unknown exporter: ${id}`);
  return e;
}

export function hasExporter(id: string): boolean {
  return getRegistry().has(id);
}

export function listExporters(): ExporterDefinition[] {
  return Array.from(getRegistry().values()).sort(
    (a, b) => (a.priority ?? 100) - (b.priority ?? 100),
  );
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
  getRegistry().clear();
}

// Self-registration side effect — must remain at the bottom of the file.
// See file header for the rationale (any-import-path registration).
import "../exporters";
