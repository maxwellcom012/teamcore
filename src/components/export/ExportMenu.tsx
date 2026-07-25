// Export UI — Phase 9B
//
// Dropdown menu offering a list of exporters. Stateless. The parent
// decides what to do when an exporter is picked.

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { ExporterDefinition } from "@/lib/export-manager";

export interface ExportMenuProps {
  exporters: readonly ExporterDefinition[];
  triggerLabel?: string;
  disabled?: boolean;
  onSelect?: (exporter: ExporterDefinition) => void;
}

export function ExportMenu({
  exporters,
  triggerLabel = "Export",
  disabled = false,
  onSelect,
}: ExportMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" disabled={disabled || exporters.length === 0}>
          {triggerLabel}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Choose format</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {exporters.length === 0 ? (
          <div className="px-2 py-1.5 text-xs text-muted-foreground">
            No exporters available.
          </div>
        ) : (
          exporters.map((e) => (
            <DropdownMenuItem
              key={e.id}
              onSelect={() => onSelect?.(e)}
              className="flex items-center justify-between gap-3"
            >
              <span className="truncate">{e.title}</span>
              <Badge variant="secondary" className="uppercase shrink-0">
                {e.format}
              </Badge>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
