// Helpers that spin up real workspaces from fixtures / builders.

import type { RawMatchEventRow } from "@/lib/football-context";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";
import type { AnalyticsFilters } from "@/lib/analytics/core/analytics-context";
import type { MatchMetadata } from "@/lib/intelligence/core/intelligence-context";
import type { AnalysisScope } from "@/lib/workspace/core/workspace-types";
import {
  createWorkspace,
  type WorkspaceHandle,
} from "@/lib/workspace/core/workspace-engine";
import { DEFAULT_ORIENTATION } from "../fixtures/match-fixtures";
import { buildMatchMetadata } from "../builders/match-metadata-builder";

export interface CreateTestWorkspaceOptions {
  events?: RawMatchEventRow[];
  orientation?: PeriodOrientationConfig;
  filters?: AnalyticsFilters;
  match?: MatchMetadata;
  analysisScope?: AnalysisScope;
  metricIds?: readonly string[];
  id?: string;
}

export function createTestWorkspace(
  opts: CreateTestWorkspaceOptions = {},
): WorkspaceHandle {
  return createWorkspace({
    id: opts.id,
    input: {
      events: opts.events ?? [],
      orientation: opts.orientation ?? DEFAULT_ORIENTATION,
      filters: opts.filters,
    },
    match: opts.match ?? buildMatchMetadata(),
    analysisScope: opts.analysisScope,
    metricIds: opts.metricIds,
  });
}

// Convenience: create + run in one call. Returns the completed workspace state.
export function runTestWorkspace(opts: CreateTestWorkspaceOptions = {}) {
  const handle = createTestWorkspace(opts);
  const state = handle.run();
  return { handle, state };
}
