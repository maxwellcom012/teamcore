// PlayerAnalysisPage — composition of Dashboard UI + widgets + football
// visualization primitives for a player-focused AnalysisWorkspace.
//
// Composition only.
import { useMemo } from "react";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { DashboardResult } from "@/lib/dashboard/core/dashboard-result";
import type {
  DashboardWidget,
  DashboardWidgetCategory,
} from "@/lib/dashboard/core/dashboard-types";
import { runDashboard } from "@/lib/dashboard/core/dashboard-engine";
import { DashboardShell } from "./DashboardShell";
import { DashboardHeader } from "./dashboard-header";
import { DashboardGrid } from "./dashboard-grid";
import { DashboardEmpty } from "./dashboard-empty";
import { DashboardError } from "./dashboard-error";
import { SectionCard, EmptyState } from "./visualizations";
import { FootballPitch, PitchLegend } from "./football";

export type PlayerAnalysisPageProps = {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
} & (
  | { workspace: AnalysisWorkspace; result?: never }
  | { result: DashboardResult; workspace?: never }
);

interface SectionSpec {
  key: DashboardWidgetCategory;
  title: string;
  description?: string;
}

const SECTIONS: readonly SectionSpec[] = [
  { key: "overview", title: "Player Overview", description: "Workspace snapshot" },
  { key: "profiles", title: "Player Profile", description: "Identity signals" },
  { key: "metrics", title: "Player Metrics", description: "Individual analytics" },
  { key: "insights", title: "Coach Insights", description: "Observations & recommendations" },
  { key: "report", title: "Player Reports", description: "Generated report documents" },
  { key: "timeline", title: "Pipeline Timeline", description: "Pipeline stages" },
  { key: "visualization", title: "Visualization References", description: "Available maps, sections, and templates" },
] as const;

function groupWidgets(
  widgets: readonly DashboardWidget[],
): Record<DashboardWidgetCategory, DashboardWidget[]> {
  const grouped: Record<DashboardWidgetCategory, DashboardWidget[]> = {
    overview: [],
    metrics: [],
    profiles: [],
    insights: [],
    report: [],
    timeline: [],
    visualization: [],
  };
  for (const w of widgets) {
    (grouped[w.category] ??= []).push(w);
  }
  for (const key of Object.keys(grouped) as DashboardWidgetCategory[]) {
    grouped[key].sort((a, b) => a.priority - b.priority);
  }
  return grouped;
}

export function PlayerAnalysisPage({
  workspace,
  result,
  title = "Player Analysis",
  subtitle,
  eyebrow = "Player",
}: PlayerAnalysisPageProps) {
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
      ? `Workspace ${workspace.id} · Status ${workspace.status}`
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
  const grouped = groupWidgets(widgets);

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
        <div className="flex flex-col gap-6">
          {SECTIONS.map((s) => {
            const items = grouped[s.key];
            return (
              <SectionCard key={s.key} title={s.title} description={s.description}>
                {items.length === 0 ? (
                  <EmptyState message={`No ${s.title.toLowerCase()} widgets.`} />
                ) : (
                  <DashboardGrid widgets={items} />
                )}
              </SectionCard>
            );
          })}

          <SectionCard
            title="Football Visualizations"
            description="Pitch canvas — layers render when prepared visualization data is available."
          >
            <div className="flex flex-col gap-3">
              <FootballPitch />
              <PitchLegend
                items={[
                  { id: "player", label: "Player", color: "hsl(var(--primary))" },
                  { id: "team", label: "Team", color: "hsl(var(--muted-foreground))" },
                ]}
              />
              <p className="text-xs text-muted-foreground">
                No prepared visualization data provided.
              </p>
            </div>
          </SectionCard>
        </div>
      )}
    </DashboardShell>
  );
}
