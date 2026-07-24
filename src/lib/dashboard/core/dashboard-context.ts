// Dashboard Data Engine — Phase 7B.2
//
// Immutable projection over an AnalysisWorkspace. Widgets receive ONLY
// this context. They cannot reach into Analytics, Intelligence, Report,
// etc. directly — every read goes through the workspace snapshot.

import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { MetricResult } from "@/lib/analytics/core/metric-result";
import type { IntelligenceFinding } from "@/lib/intelligence/core/intelligence-result";
import type { CoachInsight } from "@/lib/coach-insights/core/insight-result";
import type { TacticalProfile } from "@/lib/profile/core/profile-result";
import type { ReportSection } from "@/lib/report/core/report-result";
import type { ReportDocument } from "@/lib/report-template/core/template-result";

export interface DashboardContext {
  readonly workspace: AnalysisWorkspace;

  // Convenience getters — pure projections, no computation, no fallback logic
  // beyond returning empty arrays when a workspace slot has not been filled.
  readonly metrics: readonly MetricResult[];
  readonly findings: readonly IntelligenceFinding[];
  readonly insights: readonly CoachInsight[];
  readonly profiles: readonly TacticalProfile[];
  readonly sections: readonly ReportSection[];
  readonly documents: readonly ReportDocument[];
}

export function createDashboardContext(workspace: AnalysisWorkspace): DashboardContext {
  const ctx: DashboardContext = {
    workspace,
    metrics: workspace.analytics?.metrics ?? [],
    findings: workspace.intelligence?.findings ?? [],
    insights: workspace.coachInsights?.insights ?? [],
    profiles: workspace.profiles?.profiles ?? [],
    sections: workspace.report?.sections ?? [],
    documents: workspace.artifacts?.documents ?? workspace.documents?.documents ?? [],
  };
  return Object.freeze(ctx);
}
