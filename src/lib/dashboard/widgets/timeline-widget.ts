// timeline widget — projection of workspace.stages execution metadata.
// Pure read; no derivation beyond flattening the stage map to an array.

import { registerDashboardWidget } from "../core/dashboard-registry";
import type { DashboardContext } from "../core/dashboard-context";
import type { DashboardWidget, DashboardWidgetDefinition } from "../core/dashboard-types";
import type { StageExecutionMeta } from "@/lib/workspace/core/workspace-types";

export interface TimelineEntry {
  key: StageExecutionMeta["key"];
  startedAt: string;
  finishedAt: string;
  duration: number;
  cached: boolean;
  version: string;
  error?: string;
}

export interface TimelinePayload {
  entries: TimelineEntry[];
  createdAt: string;
  updatedAt: string;
}

const DEFINITION: DashboardWidgetDefinition<TimelinePayload> = {
  id: "timeline",
  title: "Timeline",
  category: "timeline",
  priority: 60,
  build(ctx: DashboardContext): DashboardWidget<TimelinePayload> {
    const ws = ctx.workspace;
    const entries: TimelineEntry[] = [];
    for (const stage of Object.values(ws.stages)) {
      if (!stage) continue;
      entries.push({
        key: stage.key,
        startedAt: stage.startedAt,
        finishedAt: stage.finishedAt,
        duration: stage.duration,
        cached: stage.cached,
        version: stage.version,
        error: stage.error,
      });
    }
    entries.sort((a, b) => (a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : 0));

    return {
      id: "timeline",
      title: "Timeline",
      category: "timeline",
      priority: 60,
      payload: {
        entries,
        createdAt: ws.createdAt,
        updatedAt: ws.updatedAt,
      },
      meta: { source: "workspace.stages" },
    };
  },
};

registerDashboardWidget(DEFINITION);
export default DEFINITION;
