// Analysis Workspace Engine — Phase 7B.1 (refined 7B.1.1)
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

// -- Versioning --------------------------------------------------------------
//
// These are internal architectural versions, not user-facing feature versions.
// They tag the shape of the workspace and the pipeline manifest so that
// downstream consumers (Dashboard, PDF/PPTX/CSV/JSON export, AI) can detect
// when the contract they were coded against has changed.

export const WORKSPACE_VERSION = "1.0.0";     // AnalysisWorkspace shape
export const SCHEMA_VERSION = "1.0.0";        // cached slot payload shapes
export const PIPELINE_VERSION = "1.0.0";      // manifest / execution model

// -- Status --------------------------------------------------------------

export enum WorkspaceStatus {
  Idle = "idle",
  Running = "running",
  Completed = "completed",
  Failed = "failed",
}

// -- Scope --------------------------------------------------------------

export interface AnalysisScope {
  templates: string[];
  reportScope?: ReportScope;
}

// -- Context --------------------------------------------------------------

// Immutable references captured at createWorkspace() time. Nothing on the
// context ever mutates. `Object.freeze` is applied to the object itself; do
// NOT mutate `input`, `filters`, etc. through aliasing.
export interface WorkspaceContext {
  readonly input: EngineInput;
  readonly orientation: PeriodOrientationConfig;
  readonly filters: AnalyticsFilters;
  readonly match: MatchMetadata;
  readonly analysisScope: AnalysisScope;
  readonly metricIds?: readonly string[];
}

// -- Cache slot keys ----------------------------------------------------
//
// `documents` is retained as an alias for `artifacts` for backward
// compatibility. New callers should prefer `artifacts`.

export type WorkspaceCacheKey =
  | "analytics"
  | "intelligence"
  | "coachInsights"
  | "profiles"
  | "reportSections"
  | "artifacts"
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

// Generic artifact bucket. Today it only holds ReportDocuments produced by
// the Report Template Engine, but future extractors (PDF, PPTX, CSV, JSON,
// AI briefs, …) will write into the same slot.
export interface WorkspaceArtifacts {
  documents: ReportDocument[];
}

// Legacy alias — kept so pre-refinement consumers keep compiling.
export type WorkspaceDocuments = WorkspaceArtifacts;

// -- Session --------------------------------------------------------------
//
// A workspace represents an analysis SESSION: identity plus lifecycle plus
// version envelope. Distinct from the cached pipeline outputs themselves.
export interface AnalysisSession {
  readonly id: string;
  readonly createdAt: string;   // ISO
  readonly workspaceVersion: string;
  readonly pipelineVersion: string;
  readonly schemaVersion: string;
}

// -- Execution metadata --------------------------------------------------

export interface StageExecutionMeta {
  key: WorkspaceCacheKey;
  version: string;
  startedAt: string;             // ISO
  finishedAt: string;            // ISO
  duration: number;              // ms
  cached: boolean;               // true if slot was reused (no compute)
  error?: string;
}

export type StageMetaMap = Partial<Record<WorkspaceCacheKey, StageExecutionMeta>>;

// -- Diagnostics ---------------------------------------------------------

export interface WorkspaceDiagnostics {
  cacheHits: number;
  cacheMisses: number;
  failedStages: WorkspaceCacheKey[];
  warnings: string[];
  executionDuration: number;     // ms, last run() total
  runs: number;                  // number of run() invocations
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
  at: string;
  key?: WorkspaceCacheKey;
  error?: string;
}
