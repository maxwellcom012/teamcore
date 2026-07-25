// Export UI — Phase 9B
//
// Stateless button that triggers an export request for a specific
// exporter. The parent handles the actual invocation of the Export
// Manager.

import { Button, type ButtonProps } from "@/components/ui/button";
import type { ExporterDefinition } from "@/lib/export-manager";

export interface ExportButtonProps
  extends Omit<ButtonProps, "onClick" | "children"> {
  exporter: ExporterDefinition;
  label?: string;
  onExport?: (exporter: ExporterDefinition) => void;
}

export function ExportButton({
  exporter,
  label,
  onExport,
  ...rest
}: ExportButtonProps) {
  return (
    <Button
      {...rest}
      onClick={() => onExport?.(exporter)}
    >
      {label ?? `Export as ${exporter.format.toUpperCase()}`}
    </Button>
  );
}
