// Analysis Workspace Engine — Phase 7B.1 (refined 7B.1.1)
//
// Output contract. The single source of truth downstream consumers read.

import type {
  AnalysisScope,
  AnalysisSession,
  MatchMetadata,
  StageMetaMap,
  WorkspaceAnalytics,
  WorkspaceArtifacts,
  WorkspaceCoachInsights,
  WorkspaceContext,
  WorkspaceDiagnostics,
  WorkspaceDocuments,
  WorkspaceIntelligence,
  WorkspaceProfiles,
  WorkspaceReport,
  WorkspaceStatus,
} from "./workspace-types";

export type { AnalysisScope, AnalysisSession, MatchMetadata };

export interface AnalysisWorkspace {
  id: string;
  match: MatchMetadata;
  createdAt: string;
  updatedAt: string;
  status: WorkspaceStatus;

  // Session envelope — identity + version snapshot for downstream consumers.
  session: AnalysisSession;

  // Version tags (mirrored from session for convenient access).
  workspaceVersion: string;
  pipelineVersion: string;
  schemaVersion: string;

  context: WorkspaceContext;

  // Cached engine outputs. `undefined` before the first successful run.
  analytics?: WorkspaceAnalytics;
  intelligence?: WorkspaceIntelligence;
  coachInsights?: WorkspaceCoachInsights;
  profiles?: WorkspaceProfiles;
  report?: WorkspaceReport;

  // Canonical output bucket for downstream renderers (PDF/PPTX/CSV/JSON/AI).
  artifacts?: WorkspaceArtifacts;
  // Legacy alias, kept in lockstep with `artifacts` for BC.
  documents?: WorkspaceDocuments;

  // Per-stage execution metadata for the most recent run.
  stages: StageMetaMap;

  // Roll-up diagnostics across the workspace lifetime.
  diagnostics: WorkspaceDiagnostics;

  metadata: Record<string, unknown>;

  error?: {
    message: string;
    stage?: string;
  };
}
