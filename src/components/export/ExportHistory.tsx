// Export UI — Phase 9B
//
// Stateless list view of previously generated ExportArtifact objects.
// The parent owns the list; this component only renders.

import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ExportArtifact } from "@/lib/export-manager";

export interface ExportHistoryProps {
  items: readonly ExportArtifact[];
  selectedId?: string;
  onSelect?: (artifact: ExportArtifact) => void;
  emptyLabel?: string;
  className?: string;
}

export function ExportHistory({
  items,
  selectedId,
  onSelect,
  emptyLabel = "No previous exports.",
  className,
}: ExportHistoryProps) {
  if (items.length === 0) {
    return (
      <div className="text-sm text-muted-foreground py-6 text-center">
        {emptyLabel}
      </div>
    );
  }

  return (
    <ScrollArea className={cn("max-h-72", className)}>
      <ul className="divide-y">
        {items.map((a, idx) => {
          const key = `${a.exporterId}-${a.metadata.createdAt}-${idx}`;
          const isSelected =
            selectedId !== undefined && selectedId === key;
          return (
            <li key={key}>
              <button
                type="button"
                onClick={() => onSelect?.(a)}
                className={cn(
                  "w-full text-left flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-muted/50 transition-colors",
                  isSelected && "bg-muted",
                )}
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">
                    {a.metadata.title}
                  </div>
                  <div className="truncate text-xs text-muted-foreground font-mono">
                    {a.filename}
                  </div>
                </div>
                <Badge variant="outline" className="uppercase shrink-0">
                  {a.format}
                </Badge>
              </button>
            </li>
          );
        })}
      </ul>
    </ScrollArea>
  );
}
