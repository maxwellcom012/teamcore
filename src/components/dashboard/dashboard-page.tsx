// DashboardPage — top-level Dashboard UI entry.
//
// Consumes an AnalysisWorkspace (calling runDashboard once) OR a
// pre-computed DashboardResult. It never calls any other engine.
import { useMemo } from "react";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { DashboardResult } from "@/lib/dashboard/core/dashboard-result";
import { runDashboard } from "@/lib/dashboard/core/dashboard-engine";
import { DashboardShell } from "./DashboardShell";
import { DashboardHeader } from "./dashboard-header";
import { DashboardGrid } from "./dashboard-grid";
import { DashboardEmpty } from "./dashboard-empty";
import { DashboardError } from "./dashboard-error";

export type DashboardPageProps = {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
} & (
  | { workspace: AnalysisWorkspace; result?: never }
  | { result: DashboardResult; workspace?: never }
);

export function DashboardPage({
  workspace,
  result,
  title = "Analysis Dashboard",
  subtitle,
  eyebrow = "Analysis",
}: DashboardPageProps) {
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
      <DashboardShell header={<DashboardHeader title={title} eyebrow={eyebrow} />}>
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
          subtitle={subtitle}
          eyebrow={eyebrow}
          generatedAt={generatedAt}
        />
      }
    >
      {widgets.length === 0 ? (
        <DashboardEmpty />
      ) : (
        <DashboardGrid widgets={widgets} />
      )}
    </DashboardShell>
  );
}
