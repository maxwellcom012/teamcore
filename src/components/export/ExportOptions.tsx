// Export UI — Phase 9B
//
// Grid of exporter cards. Stateless. Presentational.

import { ExportFormatCard } from "./ExportFormatCard";
import type { ExporterDefinition } from "@/lib/export-manager";

export interface ExportOptionsProps {
  exporters: readonly ExporterDefinition[];
  selectedExporterId?: string;
  disabledIds?: readonly string[];
  onSelect?: (exporter: ExporterDefinition) => void;
  emptyLabel?: string;
}

export function ExportOptions({
  exporters,
  selectedExporterId,
  disabledIds,
  onSelect,
  emptyLabel = "No exporters available.",
}: ExportOptionsProps) {
  if (exporters.length === 0) {
    return (
      <div className="text-sm text-muted-foreground py-6 text-center">
        {emptyLabel}
      </div>
    );
  }

  const disabled = new Set(disabledIds ?? []);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {exporters.map((e) => (
        <ExportFormatCard
          key={e.id}
          exporter={e}
          selected={e.id === selectedExporterId}
          disabled={disabled.has(e.id)}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
