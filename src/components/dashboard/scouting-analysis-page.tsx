// ScoutingAnalysisPage — composition only.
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

export type ScoutingAnalysisPageProps = {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
} & (
  | { workspace: AnalysisWorkspace; result?: never }
  | { result: DashboardResult; workspace?: never }
);

const SECTIONS: readonly DashboardSectionSpec[] = [
  { key: "overview", title: "Scouting Overview", description: "Workspace snapshot" },
  { key: "profiles", title: "Tactical Identity", description: "Profile signals for scouting" },
  { key: "metrics", title: "Scouting Metrics", description: "Available analytics" },
  { key: "insights", title: "Coach Insights", description: "Observations & recommendations" },
  { key: "report", title: "Scouting Reports", description: "Generated report documents" },
  { key: "timeline", title: "Pipeline Timeline", description: "Pipeline stages" },
  { key: "visualization", title: "Visual References", description: "Available maps, sections, and templates" },
] as const;

export function ScoutingAnalysisPage({
  workspace,
  result,
  title = "Scouting Analysis",
  subtitle,
  eyebrow = "Scouting",
}: ScoutingAnalysisPageProps) {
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
              { id: "target", label: "Target", color: "hsl(var(--primary))" },
              { id: "reference", label: "Reference", color: "hsl(var(--muted-foreground))" },
            ]}
          />
        </DashboardContent>
      )}
    </DashboardShell>
  );
}
