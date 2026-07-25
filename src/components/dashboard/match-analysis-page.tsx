// MatchAnalysisPage — composition of Dashboard UI + widgets + football
// visualization primitives for a single AnalysisWorkspace.
//
// Composition only:
//  - Accepts an AnalysisWorkspace OR a pre-computed DashboardResult.
//  - Calls runDashboard() only when a workspace is given.
//  - Groups widgets by category into labeled sections.
//  - No engine calls beyond runDashboard, no calculations, no derivations.
import { useMemo } from "react";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { DashboardResult } from "@/lib/dashboard/core/dashboard-result";
import type { DashboardWidget } from "@/lib/dashboard/core/dashboard-types";
import { runDashboard } from "@/lib/dashboard/core/dashboard-engine";
import { DashboardShell } from "./DashboardShell";
import { DashboardHeader } from "./dashboard-header";
import { DashboardEmpty } from "./dashboard-empty";
import { DashboardError } from "./dashboard-error";
import { DashboardWidgetRenderer } from "./DashboardWidgetRenderer";
import {
  DashboardContent,
  DashboardCategorySections,
  DashboardFootballSection,
  type DashboardSectionSpec,
} from "./layout";

export type MatchAnalysisPageProps = {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
} & (
  | { workspace: AnalysisWorkspace; result?: never }
  | { result: DashboardResult; workspace?: never }
);

const SECTIONS: readonly DashboardSectionSpec[] = [
  { key: "overview", title: "Match Overview", description: "Workspace snapshot" },
  { key: "metrics", title: "Metrics", description: "Match-wide analytics" },
  { key: "profiles", title: "Tactical Profiles", description: "Identity signals" },
  { key: "insights", title: "Coach Insights", description: "Observations & recommendations" },
  { key: "timeline", title: "Match Timeline", description: "Pipeline stages" },
  { key: "report", title: "Reports", description: "Generated report documents" },
  { key: "visualization", title: "Visualization References", description: "Available maps, sections, and templates" },
] as const;

function MatchHeader({
  workspace,
  title,
  subtitle,
  eyebrow,
  generatedAt,
}: {
  workspace?: AnalysisWorkspace;
  title: string;
  subtitle?: string;
  eyebrow: string;
  generatedAt?: string;
}) {
  const derivedSubtitle =
    subtitle ??
    (workspace
      ? `Workspace ${workspace.id} · Match ${workspace.match?.matchId ?? "—"} · Status ${workspace.status}`
      : undefined);
  return (
    <DashboardHeader
      title={title}
      subtitle={derivedSubtitle}
      eyebrow={eyebrow}
      generatedAt={generatedAt}
    />
  );
}

export function MatchAnalysisPage({
  workspace,
  result,
  title = "Match Analysis",
  subtitle,
  eyebrow = "Match",
}: MatchAnalysisPageProps) {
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

  if (!computed.ok) {
    return (
      <DashboardShell
        header={
          <MatchHeader
            workspace={workspace}
            title={title}
            subtitle={subtitle}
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
        <MatchHeader
          workspace={workspace}
          title={title}
          subtitle={subtitle}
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
              { id: "home", label: "Home", color: "hsl(var(--primary))" },
              { id: "away", label: "Away", color: "hsl(var(--muted-foreground))" },
            ]}
          />
        </DashboardContent>
      )}
    </DashboardShell>
  );
}

// Also allow direct widget rendering for callers that want a flat list.
export function MatchAnalysisWidgetList({
  widgets,
}: {
  widgets: readonly DashboardWidget[];
}) {
  return (
    <div className="flex flex-col gap-3">
      {widgets.map((w) => (
        <DashboardWidgetRenderer key={w.id} widget={w} />
      ))}
    </div>
  );
}
