// Phase 9C — Integration UI
//
// Stateless header combining workspace identity, status and an optional
// toolbar. Presentation only.

import { cn } from "@/lib/utils";
import { WorkspaceStatus } from "./WorkspaceStatus";
import { AnalysisToolbar, type AnalysisToolbarProps } from "./AnalysisToolbar";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";

export interface AnalysisHeaderProps {
  workspace: AnalysisWorkspace;
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  toolbar?: AnalysisToolbarProps;
  className?: string;
}

export function AnalysisHeader({
  workspace,
  title = "Analysis workspace",
  subtitle,
  eyebrow = "Analysis",
  toolbar,
  className,
}: AnalysisHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-primary">
          {eyebrow}
        </span>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl">
            {title}
          </h1>
          <WorkspaceStatus workspace={workspace} />
        </div>
        {subtitle ? (
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {toolbar ? <AnalysisToolbar {...toolbar} /> : null}
    </header>
  );
}
