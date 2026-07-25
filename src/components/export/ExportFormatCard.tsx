// Export UI — Phase 9B
//
// Renders a single exporter option as a selectable card. Stateless.

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ExporterDefinition } from "@/lib/export-manager";

export interface ExportFormatCardProps {
  exporter: ExporterDefinition;
  selected?: boolean;
  disabled?: boolean;
  onSelect?: (exporter: ExporterDefinition) => void;
}

export function ExportFormatCard({
  exporter,
  selected = false,
  disabled = false,
  onSelect,
}: ExportFormatCardProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => !disabled && onSelect?.(exporter)}
      className={cn(
        "text-left w-full transition-colors rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        disabled && "opacity-50 cursor-not-allowed",
      )}
      aria-pressed={selected}
    >
      <Card
        className={cn(
          "transition-colors",
          selected ? "border-primary ring-1 ring-primary" : "hover:border-muted-foreground/40",
        )}
      >
        <CardHeader className="flex flex-row items-start justify-between gap-3 pb-2">
          <div className="space-y-1">
            <CardTitle className="text-base">{exporter.title}</CardTitle>
            {exporter.description ? (
              <p className="text-sm text-muted-foreground">
                {exporter.description}
              </p>
            ) : null}
          </div>
          <Badge variant="secondary" className="uppercase">
            {exporter.format}
          </Badge>
        </CardHeader>
        <CardContent className="pt-0 text-xs text-muted-foreground space-y-1">
          <div>
            <span className="font-medium text-foreground">Extension:</span>{" "}
            .{exporter.fileExtension}
          </div>
          <div className="truncate">
            <span className="font-medium text-foreground">MIME:</span>{" "}
            {exporter.mimeType}
          </div>
          <div>
            <span className="font-medium text-foreground">Supports:</span>{" "}
            {exporter.supportedReportTemplates.join(", ")}
          </div>
        </CardContent>
      </Card>
    </button>
  );
}
