// Phase 9C — Integration UI
//
// Top-level composition: header + summary + Dashboard UI + Report UI +
// Export UI + footer. Pure presentation. Consumes an already-built
// AnalysisWorkspace and optionally pre-built DashboardResult /
// ReportDocument / ExportArtifact history + exporter definitions.
//
// No engines are executed here. When `dashboardResult` is omitted the
// composed DashboardPage will consume the workspace through the same
// projection path it already supports (no duplicated logic in this
// layer).

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { AnalysisHeader } from "./AnalysisHeader";
import { AnalysisFooter } from "./AnalysisFooter";
import { AnalysisToolbar, type AnalysisToolbarProps } from "./AnalysisToolbar";
import { WorkspaceSummary } from "./WorkspaceSummary";
import { DashboardPage } from "@/components/dashboard/dashboard-page";
import { ReportPage } from "@/components/report/ReportPage";
import {
  ExportManagerView,
  type ExportManagerViewProps,
} from "@/components/export/ExportManagerView";
import { DebugPanel } from "@/components/debug";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { DashboardResult } from "@/lib/dashboard/core/dashboard-result";
import type { ReportDocument } from "@/lib/report-template/core/template-result";

export interface AnalysisWorkspaceViewProps {
  workspace: AnalysisWorkspace;

  title?: string;
  subtitle?: string;
  eyebrow?: string;

  // Optional pre-built payloads. When omitted, downstream pages fall
  // back to their existing workspace-consumption paths (no engine work
  // is done here).
  dashboardResult?: DashboardResult;
  reportDocument?: ReportDocument;

  toolbar?: AnalysisToolbarProps;
  exportView?: ExportManagerViewProps;

  // Optional hero block rendered directly under the header (e.g. the AI
  // Tactical Match Report). Pure presentation slot — no engine work.
  hero?: ReactNode;

  showSummary?: boolean;
  showDashboard?: boolean;
  showReport?: boolean;
  showExport?: boolean;
  showFooter?: boolean;
  showDebug?: boolean;

  className?: string;
}

export function AnalysisWorkspaceView({
  workspace,
  title,
  subtitle,
  eyebrow,
  dashboardResult,
  reportDocument,
  toolbar,
  exportView,
  hero,
  showSummary = true,
  showDashboard = true,
  showReport = true,
  showExport = true,
  showFooter = true,
  showDebug = false,
  className,
}: AnalysisWorkspaceViewProps) {
  return (
    <div className={cn("flex flex-col gap-6", className)}>
      <AnalysisHeader
        workspace={workspace}
        title={title}
        subtitle={subtitle}
        eyebrow={eyebrow}
        toolbar={toolbar}
      />

      {hero}

      {showSummary ? <WorkspaceSummary workspace={workspace} /> : null}

      {showDashboard ? (
        dashboardResult ? (
          <DashboardPage result={dashboardResult} title={title ?? "Dashboard"} />
        ) : (
          <DashboardPage workspace={workspace} title={title ?? "Dashboard"} />
        )
      ) : null}

      {showReport ? (
        reportDocument ? (
          <ReportPage document={reportDocument} />
        ) : (
          <ReportPage workspace={workspace} />
        )
      ) : null}

      {showExport && exportView ? <ExportManagerView {...exportView} /> : null}

      {showDebug ? <DebugPanel workspace={workspace} /> : null}

      {showFooter ? <AnalysisFooter workspace={workspace} /> : null}
    </div>
  );
}
