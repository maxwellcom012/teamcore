// Export UI — Phase 9B
//
// Renders the metadata of an ExportArtifact returned by the Export
// Manager. Stateless. No downloading — the artifact is visualised only.

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { ExportArtifact } from "@/lib/export-manager";

export interface ExportResultProps {
  artifact?: ExportArtifact | null;
  error?: string | null;
  emptyLabel?: string;
}

export function ExportResult({
  artifact,
  error,
  emptyLabel = "No export generated yet.",
}: ExportResultProps) {
  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Export failed</AlertTitle>
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  if (!artifact) {
    return (
      <div className="text-sm text-muted-foreground py-6 text-center">
        {emptyLabel}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="text-base">{artifact.metadata.title}</CardTitle>
        <Badge variant="secondary" className="uppercase">
          {artifact.format}
        </Badge>
      </CardHeader>
      <CardContent className="text-sm space-y-2">
        <Row label="Filename" value={artifact.filename} mono />
        <Row label="MIME type" value={artifact.mimeType} mono />
        <Row label="Exporter" value={artifact.exporterId} mono />
        <Row
          label="Source report"
          value={artifact.metadata.sourceReportTemplate}
          mono
        />
        <Row label="Created" value={artifact.metadata.createdAt} mono />
      </CardContent>
    </Card>
  );
}

function Row({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className={mono ? "font-mono text-xs truncate" : "truncate"}>
        {value}
      </span>
    </div>
  );
}
