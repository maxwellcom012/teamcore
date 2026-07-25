// Export UI — Phase 9B
//
// Controlled dialog composing ExportOptions, ExportProgress and
// ExportResult into a single flow. Stateless — the parent owns all
// state (open, selection, status, artifact, error).

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ExportOptions } from "./ExportOptions";
import { ExportProgress, type ExportProgressStatus } from "./ExportProgress";
import { ExportResult } from "./ExportResult";
import type { ExporterDefinition, ExportArtifact } from "@/lib/export-manager";

export interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  exporters: readonly ExporterDefinition[];
  selectedExporterId?: string;
  onSelectExporter?: (exporter: ExporterDefinition) => void;
  onConfirm?: (exporter: ExporterDefinition) => void;
  status?: ExportProgressStatus;
  progress?: number;
  artifact?: ExportArtifact | null;
  error?: string | null;
  confirmLabel?: string;
  cancelLabel?: string;
}

export function ExportDialog({
  open,
  onOpenChange,
  title = "Export report",
  description = "Choose a format for this report.",
  exporters,
  selectedExporterId,
  onSelectExporter,
  onConfirm,
  status = "idle",
  progress = 0,
  artifact,
  error,
  confirmLabel = "Export",
  cancelLabel = "Close",
}: ExportDialogProps) {
  const selected = exporters.find((e) => e.id === selectedExporterId);
  const isRunning = status === "running";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <ExportOptions
            exporters={exporters}
            selectedExporterId={selectedExporterId}
            onSelect={onSelectExporter}
          />

          {(status !== "idle" || artifact || error) && (
            <>
              <Separator />
              <ExportProgress status={status} value={progress} />
              <ExportResult artifact={artifact ?? null} error={error ?? null} />
            </>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isRunning}
          >
            {cancelLabel}
          </Button>
          <Button
            onClick={() => selected && onConfirm?.(selected)}
            disabled={!selected || isRunning}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
