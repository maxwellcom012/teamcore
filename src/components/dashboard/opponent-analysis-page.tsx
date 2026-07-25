// OpponentAnalysisPage — composition only.
import { useMemo } from "react";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { DashboardResult } from "@/lib/dashboard/core/dashboard-result";
import { runDashboard } from "@/lib/dashboard/core/dashboard-engine";
import { DashboardShell } from "./DashboardShell";
import { DashboardHeader } from "./dashboard-header";
import { DashboardEmpty } from "./dashboard-empty";
import { DashboardError } from "./dashboard-error";
import {
  DashboardContent,
  DashboardCategorySections,
  DashboardFootballSection,
  type DashboardSectionSpec,
} from "./layout";

export type OpponentAnalysisPageProps = {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
} & (
  | { workspace: AnalysisWorkspace; result?: never }
  | { result: DashboardResult; workspace?: never }
);

const SECTIONS: readonly DashboardSectionSpec[] = [
  { key: "overview", title: "Opponent Overview", description: "Workspace snapshot" },
  { key: "profiles", title: "Opponent Profiles", description: "Tactical identity signals" },
  { key: "insights", title: "Coach Insights", description: "Observations & recommendations" },
  { key: "metrics", title: "Opponent Metrics", description: "Aggregated analytics" },
  { key: "report", title: "Opponent Reports", description: "Generated report documents" },
  { key: "timeline", title: "Pipeline Timeline", description: "Pipeline stages" },
  { key: "visualization", title: "Visualization References", description: "Available maps, sections, and templates" },
] as const;

export function OpponentAnalysisPage({
  workspace,
  result,
  title = "Opponent Analysis",
  subtitle,
  eyebrow = "Opponent",
}: OpponentAnalysisPageProps) {
  const computed = useMemo(() => {
    if (result) return { ok: true as const, value: result };
    try {
      return { ok: true as const, value: runDashboard(workspace!) };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }, [workspace, result]);

  const derivedSubtitle =
    subtitle ??
    (workspace
      ? `Workspace ${workspace.id} · Match ${workspace.match?.matchId ?? "—"} · Status ${workspace.status}`
      : undefined);

  if (!computed.ok) {
    return (
      <DashboardShell
        header={
          <DashboardHeader
            title={title}
            subtitle={derivedSubtitle}
            eyebrow={eyebrow}
          />
        }
      >
        <DashboardError message={computed.error} />
      </DashboardShell>
    );
  }

  const { widgets, generatedAt } = computed.value;

  return (
    <DashboardShell
      header={
        <DashboardHeader
          title={title}
          subtitle={derivedSubtitle}
          eyebrow={eyebrow}
          generatedAt={generatedAt}
        />
      }
    >
      {widgets.length === 0 ? (
        <DashboardEmpty />
      ) : (
        <DashboardContent>
          <DashboardCategorySections sections={SECTIONS} widgets={widgets} />
          <DashboardFootballSection
            legend={[
              { id: "opponent", label: "Opponent", color: "hsl(var(--primary))" },
              { id: "reference", label: "Reference", color: "hsl(var(--muted-foreground))" },
            ]}
          />
        </DashboardContent>
      )}
    </DashboardShell>
  );
}
