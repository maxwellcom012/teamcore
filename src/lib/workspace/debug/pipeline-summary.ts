// Pipeline Diagnostics — Phase 10D
//
// Read-only summary shapes describing an AnalysisWorkspace's produced
// artifacts. Pure data. No logic, no I/O.

import type { WorkspaceCacheKey, WorkspaceStatus } from "../core/workspace-types";

export interface RegistryCounts {
  metrics: number;
  intelligence: number;
  insights: number;
  profiles: number;
  reportSections: number;
  reportTemplates: number;
  exporters: number;
}

export interface StageTimingSummary {
  key: WorkspaceCacheKey;
  version: string;
  duration: number;
  cached: boolean;
  startedAt: string;
  finishedAt: string;
  error?: string;
}

export interface PipelineSummary {
  workspaceId: string;
  status: WorkspaceStatus;

  eventCount: number;
  possessionCount: number;

  metricCount: number;
  metricsByCategory: Record<string, number>;

  findingCount: number;
  insightCount: number;
  profileCount: number;
  reportSectionCount: number;
  documentCount: number;

  registries: RegistryCounts;

  stages: StageTimingSummary[];
  totalDuration: number;
}

export type PipelineWarning =
  | { kind: "empty_stage"; stage: WorkspaceCacheKey; message: string }
  | { kind: "missing_dependency"; owner: string; refKind: string; refId: string; message: string }
  | { kind: "registry_empty"; registry: keyof RegistryCounts; message: string };

export type PipelineError =
  | { kind: "workspace_failed"; stage?: string; message: string }
  | { kind: "stage_error"; stage: WorkspaceCacheKey; message: string };

export interface ValidationResult {
  summary: PipelineSummary;
  warnings: PipelineWarning[];
  errors: PipelineError[];
  ok: boolean;
}
