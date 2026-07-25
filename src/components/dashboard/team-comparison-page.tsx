// TeamComparisonPage — side-by-side composition of two Dashboards.
//
// Composition only:
//  - Accepts two AnalysisWorkspaces OR two DashboardResults.
//  - Calls runDashboard() once per workspace when workspaces are supplied.
//  - Renders each side using the existing DashboardGrid.
//  - No comparisons, no diffs, no merges, no calculations.
import { useMemo } from "react";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { DashboardResult } from "@/lib/dashboard/core/dashboard-result";
import { runDashboard } from "@/lib/dashboard/core/dashboard-engine";
import { DashboardShell } from "./DashboardShell";
import { DashboardHeader } from "./dashboard-header";
import { DashboardGrid } from "./dashboard-grid";
import { DashboardError } from "./dashboard-error";
import { SectionCard, EmptyState } from "./visualizations";
import { FootballPitch, PitchLegend } from "./football";

type SideInput =
  | { workspace: AnalysisWorkspace; result?: never }
  | { result: DashboardResult; workspace?: never };

export type TeamComparisonPageProps = {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  leftLabel?: string;
  rightLabel?: string;
  left: SideInput;
  right: SideInput;
};

type Computed =
  | { ok: true; value: DashboardResult }
  | { ok: false; error: string };

function computeSide(side: SideInput): Computed {
  if ("result" in side && side.result) {
    return { ok: true, value: side.result };
  }
  try {
    return { ok: true, value: runDashboard(side.workspace!) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function SidePanel({
  label,
  computed,
}: {
  label: string;
  computed: Computed;
}) {
  if (!computed.ok) {
    return (
      <SectionCard title={label}>
        <DashboardError message={computed.error} />
      </SectionCard>
    );
  }
  const { widgets, generatedAt } = computed.value;
  return (
    <SectionCard
      title={label}
      description={
        generatedAt ? new Date(generatedAt).toLocaleString() : undefined
      }
    >
      {widgets.length === 0 ? (
        <EmptyState message="No widgets available." />
      ) : (
        <DashboardGrid widgets={widgets} />
      )}
    </SectionCard>
  );
}

export function TeamComparisonPage({
  left,
  right,
  title = "Team Comparison",
  subtitle,
  eyebrow = "Comparison",
  leftLabel = "Team A",
  rightLabel = "Team B",
}: TeamComparisonPageProps) {
  const leftComputed = useMemo(() => computeSide(left), [left]);
  const rightComputed = useMemo(() => computeSide(right), [right]);

  return (
    <DashboardShell
      header={
        <DashboardHeader
          title={title}
          subtitle={subtitle}
          eyebrow={eyebrow}
        />
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SidePanel label={leftLabel} computed={leftComputed} />
        <SidePanel label={rightLabel} computed={rightComputed} />
      </div>

      <SectionCard
        title="Football Visualizations"
        description="Pitch canvas — layers render when prepared visualization data is available."
      >
        <div className="flex flex-col gap-3">
          <FootballPitch />
          <PitchLegend
            items={[
              { id: "left", label: leftLabel, color: "hsl(var(--primary))" },
              {
                id: "right",
                label: rightLabel,
                color: "hsl(var(--muted-foreground))",
              },
            ]}
          />
          <p className="text-xs text-muted-foreground">
            No prepared visualization data provided.
          </p>
        </div>
      </SectionCard>
    </DashboardShell>
  );
}
