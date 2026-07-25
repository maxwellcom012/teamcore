// Phase 9C — Integration UI
//
// Stateless summary card for an AnalysisWorkspace. Reads only from the
// workspace snapshot; performs no computation.

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WorkspaceStatus } from "./WorkspaceStatus";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";

export interface WorkspaceSummaryProps {
  workspace: AnalysisWorkspace;
  title?: string;
  className?: string;
}

export function WorkspaceSummary({
  workspace,
  title = "Analysis workspace",
  className,
}: WorkspaceSummaryProps) {
  const rows: Array<{ label: string; value: string | number }> = [
    { label: "Metrics", value: workspace.analytics?.metrics.length ?? 0 },
    { label: "Findings", value: workspace.intelligence?.findings.length ?? 0 },
    { label: "Insights", value: workspace.coachInsights?.insights.length ?? 0 },
    { label: "Profiles", value: workspace.profiles?.profiles.length ?? 0 },
    { label: "Report sections", value: workspace.report?.sections.length ?? 0 },
    {
      label: "Documents",
      value:
        workspace.artifacts?.documents.length ??
        workspace.documents?.documents.length ??
        0,
    },
  ];

  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-base">{title}</CardTitle>
          <p className="text-xs text-muted-foreground">
            Updated {new Date(workspace.updatedAt).toLocaleString()}
          </p>
        </div>
        <WorkspaceStatus workspace={workspace} />
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {rows.map((r) => (
            <div key={r.label} className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">{r.label}</dt>
              <dd className="text-lg font-semibold tabular-nums">{r.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
