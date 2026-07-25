// Builder for AnalysisWorkspace shells. Does NOT execute the pipeline.
// Use `createTestWorkspace` (in helpers) to actually run engines.

import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type {
  AnalysisSession,
  WorkspaceContext,
  WorkspaceDiagnostics,
} from "@/lib/workspace/core/workspace-types";
import {
  PIPELINE_VERSION,
  SCHEMA_VERSION,
  WORKSPACE_VERSION,
  WorkspaceStatus,
} from "@/lib/workspace/core/workspace-types";
import { buildMatchMetadata } from "./match-metadata-builder";

function emptyDiagnostics(): WorkspaceDiagnostics {
  return {
    cacheHits: 0,
    cacheMisses: 0,
    failedStages: [],
    warnings: [],
    executionDuration: 0,
    runs: 0,
  };
}

function emptyContext(): WorkspaceContext {
  return Object.freeze<WorkspaceContext>({
    input: { events: [], orientation: { firstHalf: "up", secondHalf: "down" } },
    orientation: { firstHalf: "up", secondHalf: "down" },
    filters: {},
    match: {},
    analysisScope: { templates: [] },
    metricIds: undefined,
  });
}

export function buildWorkspaceShell(
  overrides: Partial<AnalysisWorkspace> = {},
): AnalysisWorkspace {
  const now = new Date().toISOString();
  const id = overrides.id ?? "ws_test";
  const session: AnalysisSession = Object.freeze({
    id,
    createdAt: now,
    workspaceVersion: WORKSPACE_VERSION,
    pipelineVersion: PIPELINE_VERSION,
    schemaVersion: SCHEMA_VERSION,
  });
  return {
    id,
    match: buildMatchMetadata(),
    createdAt: now,
    updatedAt: now,
    status: WorkspaceStatus.Idle,
    session,
    workspaceVersion: WORKSPACE_VERSION,
    pipelineVersion: PIPELINE_VERSION,
    schemaVersion: SCHEMA_VERSION,
    context: emptyContext(),
    stages: {},
    diagnostics: emptyDiagnostics(),
    metadata: {},
    ...overrides,
  };
}
