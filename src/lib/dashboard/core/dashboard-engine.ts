// Dashboard Data Engine — Phase 7B.2
//
// Pure orchestrator. Given an AnalysisWorkspace, builds every registered
// widget and returns a stable, sorted DashboardResult. No caching, no
// side effects, no I/O.

import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import { createDashboardContext } from "./dashboard-context";
import { listDashboardWidgets } from "./dashboard-registry";
import type { DashboardResult } from "./dashboard-result";
import type { DashboardWidget } from "./dashboard-types";

export function runDashboard(workspace: AnalysisWorkspace): DashboardResult {
  const ctx = createDashboardContext(workspace);
  const widgets: DashboardWidget[] = [];

  for (const def of listDashboardWidgets()) {
    const w = def.build(ctx);
    if (w) widgets.push(w);
  }

  // Stable ordering: priority ascending, then category, then id.
  widgets.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.category !== b.category) return a.category < b.category ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  return {
    widgets,
    generatedAt: new Date().toISOString(),
    workspaceId: workspace.id,
  };
}

// Full-pipeline alias for symmetry with lower layers (`runEngine`).
export function runEngine(input: AnalysisWorkspace): DashboardResult {
  return runDashboard(input);
}
