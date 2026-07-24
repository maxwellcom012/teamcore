// Analysis Workspace Engine — Phase 7B.1
//
// Immutable workspace context builder.

import type { EngineInput } from "@/lib/analytics/core/analytics-engine";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";
import type { AnalyticsFilters } from "@/lib/analytics/core/analytics-context";
import type {
  AnalysisScope,
  MatchMetadata,
  WorkspaceContext,
} from "./workspace-types";

export interface WorkspaceContextInput {
  input: EngineInput;
  match?: MatchMetadata;
  analysisScope?: AnalysisScope;
  metricIds?: readonly string[];
}

export function buildWorkspaceContext(
  input: WorkspaceContextInput,
): WorkspaceContext {
  const orientation: PeriodOrientationConfig = input.input.orientation;
  const filters: AnalyticsFilters = input.input.filters ?? {};
  const analysisScope: AnalysisScope =
    input.analysisScope ?? { templates: [] };

  return Object.freeze<WorkspaceContext>({
    input: input.input,
    orientation,
    filters,
    match: input.match ?? {},
    analysisScope,
    metricIds: input.metricIds,
  });
}
