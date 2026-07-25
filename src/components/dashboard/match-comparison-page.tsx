// MatchComparisonPage — side-by-side composition of two Match Dashboards.
import { useMemo } from "react";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { DashboardResult } from "@/lib/dashboard/core/dashboard-result";
import { runDashboard } from "@/lib/dashboard/core/dashboard-engine";
import { DashboardShell } from "./DashboardShell";
import { DashboardHeader } from "./dashboard-header";
import { DashboardGrid } from "./dashboard-grid";
import { DashboardError } from "./dashboard-error";
import { EmptyState } from "./visualizations";
import {
  DashboardContent,
  DashboardSection,
  DashboardTwoColumn,
  DashboardFootballSection,
} from "./layout";

type SideInput =
  | { workspace: AnalysisWorkspace; result?: never }
  | { result: DashboardResult; workspace?: never };

export type MatchComparisonPageProps = {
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

function SidePanel({ label, computed }: { label: string; computed: Computed }) {
  if (!computed.ok) {
    return (
      <DashboardSection title={label}>
        <DashboardError message={computed.error} />
      </DashboardSection>
    );
  }
  const { widgets, generatedAt } = computed.value;
  return (
    <DashboardSection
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
    </DashboardSection>
  );
}

export function MatchComparisonPage({
  left,
  right,
  title = "Match Comparison",
  subtitle,
  eyebrow = "Comparison",
  leftLabel = "Match A",
  rightLabel = "Match B",
}: MatchComparisonPageProps) {
  const leftComputed = useMemo(() => computeSide(left), [left]);
  const rightComputed = useMemo(() => computeSide(right), [right]);

  return (
    <DashboardShell
      header={
        <DashboardHeader title={title} subtitle={subtitle} eyebrow={eyebrow} />
      }
    >
      <DashboardContent>
        <DashboardTwoColumn>
          <SidePanel label={leftLabel} computed={leftComputed} />
          <SidePanel label={rightLabel} computed={rightComputed} />
        </DashboardTwoColumn>

        <DashboardFootballSection
          legend={[
            { id: "left", label: leftLabel, color: "hsl(var(--primary))" },
            { id: "right", label: rightLabel, color: "hsl(var(--muted-foreground))" },
          ]}
        />
      </DashboardContent>
    </DashboardShell>
  );
}
