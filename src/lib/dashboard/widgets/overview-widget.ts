// overview widget — workspace status, match info, generated time.
// Pure projection. No calculations.

import { registerDashboardWidget } from "../core/dashboard-registry";
import type { DashboardContext } from "../core/dashboard-context";
import type { DashboardWidget, DashboardWidgetDefinition } from "../core/dashboard-types";
import type { MatchMetadata } from "@/lib/workspace/core/workspace-result";
import type { WorkspaceStatus } from "@/lib/workspace/core/workspace-types";

export interface OverviewPayload {
  workspaceId: string;
  status: WorkspaceStatus;
  match: MatchMetadata;
  createdAt: string;
  updatedAt: string;
  generatedAt: string;
  workspaceVersion: string;
  pipelineVersion: string;
  schemaVersion: string;
}

const DEFINITION: DashboardWidgetDefinition<OverviewPayload> = {
  id: "overview",
  title: "Overview",
  category: "overview",
  priority: 10,
  build(ctx: DashboardContext): DashboardWidget<OverviewPayload> {
    const ws = ctx.workspace;
    return {
      id: "overview",
      title: "Overview",
      category: "overview",
      priority: 10,
      payload: {
        workspaceId: ws.id,
        status: ws.status,
        match: ws.match,
        createdAt: ws.createdAt,
        updatedAt: ws.updatedAt,
        generatedAt: new Date().toISOString(),
        workspaceVersion: ws.workspaceVersion,
        pipelineVersion: ws.pipelineVersion,
        schemaVersion: ws.schemaVersion,
      },
      meta: {
        source: "workspace",
      },
    };
  },
};

registerDashboardWidget(DEFINITION);
export default DEFINITION;
