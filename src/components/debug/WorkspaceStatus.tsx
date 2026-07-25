// Phase 10D — Developer Debug Panel

import { cn } from "@/lib/utils";
import { WorkspaceStatus as Status } from "@/lib/workspace/core/workspace-types";

export interface WorkspaceStatusProps {
  workspaceId: string;
  status: Status;
}

const toneByStatus: Record<Status, string> = {
  [Status.Idle]: "bg-muted text-muted-foreground",
  [Status.Running]: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  [Status.Completed]: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  [Status.Failed]: "bg-red-500/15 text-red-600 dark:text-red-400",
};

export function WorkspaceStatusView({ workspaceId, status }: WorkspaceStatusProps) {
  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <div className="flex flex-col">
        <span className="text-muted-foreground">Workspace</span>
        <span className="font-mono">{workspaceId}</span>
      </div>
      <span
        className={cn(
          "rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
          toneByStatus[status] ?? "bg-muted",
        )}
      >
        {status}
      </span>
    </div>
  );
}
