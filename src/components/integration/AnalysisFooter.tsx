// Phase 9C — Integration UI
//
// Stateless footer showing workspace identity and version envelope.

import { cn } from "@/lib/utils";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";

export interface AnalysisFooterProps {
  workspace: AnalysisWorkspace;
  className?: string;
}

export function AnalysisFooter({ workspace, className }: AnalysisFooterProps) {
  const items: Array<{ label: string; value: string }> = [
    { label: "Workspace", value: workspace.id },
    { label: "Workspace v", value: workspace.workspaceVersion },
    { label: "Pipeline v", value: workspace.pipelineVersion },
    { label: "Schema v", value: workspace.schemaVersion },
    { label: "Created", value: new Date(workspace.createdAt).toLocaleString() },
  ];

  return (
    <footer
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3 text-xs text-muted-foreground",
        className,
      )}
    >
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1">
          <span className="uppercase tracking-wide">{i.label}</span>
          <span className="font-mono text-foreground/80">{i.value}</span>
        </span>
      ))}
    </footer>
  );
}
