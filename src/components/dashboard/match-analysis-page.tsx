// MatchAnalysisPage — composition of Dashboard UI + widgets + football
// visualization primitives for a single AnalysisWorkspace.
//
// Composition only:
//  - Accepts an AnalysisWorkspace OR a pre-computed DashboardResult.
//  - Calls runDashboard() only when a workspace is given.
//  - Groups widgets by category into labeled SectionCards.
//  - No engine calls beyond runDashboard, no calculations, no derivations.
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
import { DashboardWidgetRenderer } from "./DashboardWidgetRenderer";
import { SectionCard, EmptyState } from "./visualizations";
import { FootballPitch, PitchLegend } from "./football";

export type MatchAnalysisPageProps = {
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
  { key: "overview", title: "Match Overview", description: "Workspace snapshot" },
  { key: "metrics", title: "Metrics", description: "Match-wide analytics" },
  { key: "profiles", title: "Tactical Profiles", description: "Identity signals" },
  { key: "insights", title: "Coach Insights", description: "Observations & recommendations" },
  { key: "timeline", title: "Match Timeline", description: "Pipeline stages" },
  { key: "report", title: "Reports", description: "Generated report documents" },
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
  const grouped = groupWidgets(widgets);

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
        <div className="flex flex-col gap-6">
          {SECTIONS.map((s) => {
            const items = grouped[s.key];
            return (
              <SectionCard
                key={s.key}
                title={s.title}
                description={s.description}
              >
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
                  { id: "home", label: "Home", color: "hsl(var(--primary))" },
                  { id: "away", label: "Away", color: "hsl(var(--muted-foreground))" },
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
