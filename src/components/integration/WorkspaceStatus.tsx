// Phase 9C — Integration UI
//
// Stateless badge visualising an AnalysisWorkspace lifecycle status.

import { Badge } from "@/components/ui/badge";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import { WorkspaceStatus as Status } from "@/lib/workspace/core/workspace-types";

export interface WorkspaceStatusProps {
  workspace: AnalysisWorkspace;
  className?: string;
}

const VARIANT: Record<Status, "default" | "secondary" | "destructive" | "outline"> = {
  [Status.Idle]: "outline",
  [Status.Running]: "secondary",
  [Status.Completed]: "default",
  [Status.Failed]: "destructive",
};

const LABEL: Record<Status, string> = {
  [Status.Idle]: "Idle",
  [Status.Running]: "Running",
  [Status.Completed]: "Completed",
  [Status.Failed]: "Failed",
};

export function WorkspaceStatus({ workspace, className }: WorkspaceStatusProps) {
  return (
    <Badge variant={VARIANT[workspace.status]} className={className}>
      {LABEL[workspace.status]}
    </Badge>
  );
}
