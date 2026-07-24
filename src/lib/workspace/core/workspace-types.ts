// Analysis Workspace Engine — Phase 7B.1
//
// Type-only contracts. No logic.

import type { AnalyticsContext } from "@/lib/analytics/core/analytics-context";
import type { MetricResult } from "@/lib/analytics/core/metric-result";
import type { IntelligenceFinding } from "@/lib/intelligence/core/intelligence-result";
import type { CoachInsight } from "@/lib/coach-insights/core/insight-result";
import type { TacticalProfile } from "@/lib/profile/core/profile-result";
import type { ReportSection } from "@/lib/report/core/report-result";
import type { ReportDocument } from "@/lib/report-template/core/template-result";
import type { EngineInput } from "@/lib/analytics/core/analytics-engine";
import type { MatchMetadata } from "@/lib/intelligence/core/intelligence-context";
import type { AnalyticsFilters } from "@/lib/analytics/core/analytics-context";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";
import type { ReportScope } from "@/lib/report-template/core/template-types";

export type { MatchMetadata };

// -- Status --------------------------------------------------------------

export enum WorkspaceStatus {
  Idle = "idle",
  Running = "running",
  Completed = "completed",
  Failed = "failed",
}

// -- Scope --------------------------------------------------------------

// Chooses which downstream template documents to assemble. The workspace
// itself is agnostic — it just forwards these to the Report Template
// Engine one document at a time.
export interface AnalysisScope {
  templates: string[];         // template ids to render (may be empty)
  reportScope?: ReportScope;   // scope forwarded to every template
}

// -- Context --------------------------------------------------------------

// Immutable references captured at createWorkspace() time. Nothing else
// ever mutates on the context. The `input` is what the pipeline consumes.
export interface WorkspaceContext {
  readonly input: EngineInput;                 // raw engine input (opaque here)
  readonly orientation: PeriodOrientationConfig;
  readonly filters: AnalyticsFilters;
  readonly match: MatchMetadata;
  readonly analysisScope: AnalysisScope;
  readonly metricIds?: readonly string[];      // optional metric subset
}

// -- Cache slot keys ----------------------------------------------------

export type WorkspaceCacheKey =
  | "analytics"
  | "intelligence"
  | "coachInsights"
  | "profiles"
  | "reportSections"
  | "documents";

// -- Layer outputs stored on the workspace ------------------------------

export interface WorkspaceAnalytics {
  context: AnalyticsContext;
  metrics: MetricResult[];
}

export interface WorkspaceIntelligence {
  findings: IntelligenceFinding[];
}

export interface WorkspaceCoachInsights {
  insights: CoachInsight[];
}

export interface WorkspaceProfiles {
  profiles: TacticalProfile[];
}

export interface WorkspaceReport {
  sections: ReportSection[];
}

export interface WorkspaceDocuments {
  documents: ReportDocument[];
}

// -- Events -------------------------------------------------------------

export type WorkspaceEventName =
  | "workspace:created"
  | "workspace:running"
  | "workspace:completed"
  | "workspace:failed"
  | "workspace:updated";

export interface WorkspaceEvent {
  type: WorkspaceEventName;
  workspaceId: string;
  at: string;                              // ISO timestamp
  key?: WorkspaceCacheKey;                 // set for updated / partial refresh
  error?: string;                          // set for workspace:failed
}
