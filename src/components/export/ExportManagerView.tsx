// Export UI — Phase 9B
//
// Higher-level composition combining exporter selection, progress,
// current artifact, and history into a single view. Stateless — the
// parent supplies data and callbacks.

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ExportOptions } from "./ExportOptions";
import { ExportProgress, type ExportProgressStatus } from "./ExportProgress";
import { ExportResult } from "./ExportResult";
import { ExportHistory } from "./ExportHistory";
import { ExportButton } from "./ExportButton";
import type { ExporterDefinition, ExportArtifact } from "@/lib/export-manager";

export interface ExportManagerViewProps {
  title?: string;
  description?: string;
  exporters: readonly ExporterDefinition[];
  selectedExporterId?: string;
  onSelectExporter?: (exporter: ExporterDefinition) => void;
  onExport?: (exporter: ExporterDefinition) => void;
  status?: ExportProgressStatus;
  progress?: number;
  artifact?: ExportArtifact | null;
  error?: string | null;
  history?: readonly ExportArtifact[];
  onSelectHistory?: (artifact: ExportArtifact) => void;
}

export function ExportManagerView({
  title = "Export",
  description = "Generate an abstract export artifact from the current report.",
  exporters,
  selectedExporterId,
  onSelectExporter,
  onExport,
  status = "idle",
  progress = 0,
  artifact,
  error,
  history = [],
  onSelectHistory,
}: ExportManagerViewProps) {
  const selected = exporters.find((e) => e.id === selectedExporterId);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{title}</CardTitle>
            {description ? (
              <p className="text-sm text-muted-foreground">{description}</p>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-4">
            <ExportOptions
              exporters={exporters}
              selectedExporterId={selectedExporterId}
              onSelect={onSelectExporter}
            />

            <div className="flex justify-end">
              {selected ? (
                <ExportButton exporter={selected} onExport={onExport} />
              ) : null}
            </div>

            <Separator />

            <ExportProgress status={status} value={progress} />
            <ExportResult artifact={artifact ?? null} error={error ?? null} />
          </CardContent>
        </Card>
      </div>

      <div>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">History</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ExportHistory items={history} onSelect={onSelectHistory} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
