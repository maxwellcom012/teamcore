// Plugin registry for exporters. Exporter modules self-register at
// import time. The engine has zero knowledge of specific exporters.
//
// Deterministic registration across import paths:
//
//   1. The trailing `import "../exporters"` at the bottom guarantees that
//      loading this module — through the package barrel OR through a deep
//      alias such as `@/lib/export-manager/core/export-registry` — also
//      evaluates the built-in exporter modules, which call
//      `registerExporter` on import. Mirrors the Report Template Engine.
//
//   2. The backing Map is stored on `globalThis` under a versioned
//      Symbol.for() key rather than a module-scope `let`/`const`. ESM
//      hoists the side-effect `import` above local declarations, so a
//      module-scope binding would hit a TDZ error the moment an exporter
//      calls `registerExporter` during its own evaluation. Using
//      `globalThis` also collapses any accidental double-instantiation of
//      this module (Vite/HMR, aliased deep paths) onto a single shared
//      registry — the "one registry instance at runtime" invariant.

import type { ExporterDefinition, ExportFormat } from "./export-types";

type RegistryHost = { [k: symbol]: Map<string, ExporterDefinition> | undefined };

function getRegistry(): Map<string, ExporterDefinition> {
  // Symbol.for() is resolved on every call — cheap, and safe against the
  // ESM hoisting of the bottom-of-file side-effect `import` above any
  // module-scope `const`/`let` binding.
  const key = Symbol.for("shabana.export-manager.exporter-registry.v1");
  const host = globalThis as unknown as RegistryHost;
  let registry = host[key];
  if (!registry) {
    registry = new Map<string, ExporterDefinition>();
    host[key] = registry;
  }
  return registry;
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
