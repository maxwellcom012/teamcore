// Analysis Workspace Engine — Phase 7B.1
//
// Output contract. The single source of truth downstream consumers read.

import type {
  AnalysisScope,
  MatchMetadata,
  WorkspaceAnalytics,
  WorkspaceCoachInsights,
  WorkspaceContext,
  WorkspaceDocuments,
  WorkspaceIntelligence,
  WorkspaceProfiles,
  WorkspaceReport,
  WorkspaceStatus,
} from "./workspace-types";

export type { AnalysisScope, MatchMetadata };

export interface AnalysisWorkspace {
  id: string;
  match: MatchMetadata;
  createdAt: string;                        // ISO timestamp
  updatedAt: string;                        // ISO timestamp
  status: WorkspaceStatus;

  context: WorkspaceContext;

  // Cached engine outputs. `undefined` before the first successful run
  // (or after disposal).
  analytics?: WorkspaceAnalytics;
  intelligence?: WorkspaceIntelligence;
  coachInsights?: WorkspaceCoachInsights;
  profiles?: WorkspaceProfiles;
  report?: WorkspaceReport;
  documents?: WorkspaceDocuments;

  metadata: Record<string, unknown>;

  // Failure details when status === Failed.
  error?: {
    message: string;
    stage?: string;
  };
}
