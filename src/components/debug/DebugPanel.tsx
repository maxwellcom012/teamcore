// Phase 10D — Developer Debug Panel
//
// Pure presentation. Consumes the read-only workspace debug layer.
// No engine execution, no mutation, no reruns.

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import { validateWorkspace } from "@/lib/workspace/debug/pipeline-validator";

import { DebugSection } from "./DebugSection";
import { WorkspaceStatusView } from "./WorkspaceStatus";
import { PipelineSummaryView } from "./PipelineSummary";
import { RegistryStatus } from "./RegistryStatus";
import { MetricCategorySummary } from "./MetricCategorySummary";
import { StageTimeline } from "./StageTimeline";
import { WarningsList } from "./WarningsList";
import { ErrorsList } from "./ErrorsList";
import { ValidationReport } from "./ValidationReport";

export interface DebugPanelProps {
  workspace: AnalysisWorkspace;
  className?: string;
}

export function DebugPanel({ workspace, className }: DebugPanelProps) {
  const result = useMemo(() => validateWorkspace(workspace), [workspace]);
  const { summary, warnings, errors } = result;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Developer Debug
        </h2>
        <span className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
          read-only
        </span>
      </div>

      <ValidationReport result={result} />

      <DebugSection title="Workspace">
        <WorkspaceStatusView
          workspaceId={summary.workspaceId}
          status={summary.status}
        />
      </DebugSection>

      <DebugSection title="Pipeline Summary">
        <PipelineSummaryView summary={summary} />
      </DebugSection>

      <DebugSection title="Registries">
        <RegistryStatus registries={summary.registries} />
      </DebugSection>

      <DebugSection title="Metric Categories" defaultOpen={false}>
        <MetricCategorySummary metricsByCategory={summary.metricsByCategory} />
      </DebugSection>

      <DebugSection title="Stage Timings">
        <StageTimeline stages={summary.stages} />
      </DebugSection>

      <DebugSection
        title="Warnings"
        subtitle={`${warnings.length} entr${warnings.length === 1 ? "y" : "ies"}`}
        defaultOpen={warnings.length > 0}
      >
        <WarningsList warnings={warnings} />
      </DebugSection>

      <DebugSection
        title="Errors"
        subtitle={`${errors.length} entr${errors.length === 1 ? "y" : "ies"}`}
        defaultOpen={errors.length > 0}
      >
        <ErrorsList errors={errors} />
      </DebugSection>
    </div>
  );
}
