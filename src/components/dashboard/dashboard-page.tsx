// DashboardPage — top-level dashboard entry.
//
// Receives an AnalysisWorkspace, calls runDashboard(workspace), and renders
// the resulting DashboardResult. No other engine is called from here.
import { useMemo } from "react";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import { runDashboard } from "@/lib/dashboard/core/dashboard-engine";
import { DashboardLayout } from "./dashboard-layout";
import { DashboardHeader } from "./dashboard-header";
import { DashboardGrid } from "./dashboard-grid";
import { DashboardEmpty } from "./dashboard-empty";
import { DashboardError } from "./dashboard-error";

export interface DashboardPageProps {
  workspace: AnalysisWorkspace;
  title?: string;
  subtitle?: string;
  eyebrow?: string;
}

export function DashboardPage({
  workspace,
  title = "Analysis Dashboard",
  subtitle,
  eyebrow = "Analysis",
}: DashboardPageProps) {
  const result = useMemo(() => {
    try {
      return { ok: true as const, value: runDashboard(workspace) };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }, [workspace]);

  if (!result.ok) {
    return (
      <DashboardLayout header={<DashboardHeader title={title} eyebrow={eyebrow} />}>
        <DashboardError message={result.error} />
      </DashboardLayout>
    );
  }

  const { widgets, generatedAt } = result.value;

  return (
    <DashboardLayout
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
    </DashboardLayout>
  );
}
