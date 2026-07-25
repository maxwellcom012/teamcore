// Phase 9C — Integration UI
//
// Stateless export action bar. Delegates to the ExportMenu for format
// selection when multiple exporters are provided; falls back to a
// single ExportButton when exactly one exporter is available.

import { ExportMenu } from "@/components/export/ExportMenu";
import { ExportButton } from "@/components/export/ExportButton";
import { cn } from "@/lib/utils";
import type { ExporterDefinition } from "@/lib/export-manager";

export interface ExportActionsProps {
  exporters: readonly ExporterDefinition[];
  onExport?: (exporter: ExporterDefinition) => void;
  onOpenExportDialog?: () => void;
  disabled?: boolean;
  className?: string;
}

export function ExportActions({
  exporters,
  onExport,
  onOpenExportDialog,
  disabled,
  className,
}: ExportActionsProps) {
  if (exporters.length === 0) return null;

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {exporters.length === 1 ? (
        <ExportButton
          exporter={exporters[0]}
          onExport={onExport}
          disabled={disabled}
          size="sm"
        />
      ) : (
        <ExportMenu
          exporters={exporters}
          onSelect={onExport}
          disabled={disabled}
        />

      )}
      {onOpenExportDialog ? (
        <button
          type="button"
          onClick={onOpenExportDialog}
          disabled={disabled}
          className="text-xs text-muted-foreground underline-offset-4 hover:underline disabled:opacity-50"
        >
          More options
        </button>
      ) : null}
    </div>
  );
}
