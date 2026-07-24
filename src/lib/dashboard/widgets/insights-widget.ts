// insights widget — projection of workspace.coachInsights.insights.

import { registerDashboardWidget } from "../core/dashboard-registry";
import type { DashboardContext } from "../core/dashboard-context";
import type { DashboardWidget, DashboardWidgetDefinition } from "../core/dashboard-types";
import type { CoachInsight } from "@/lib/coach-insights/core/insight-result";

export interface InsightsPayload {
  insights: readonly CoachInsight[];
  count: number;
}

const DEFINITION: DashboardWidgetDefinition<InsightsPayload> = {
  id: "insights",
  title: "Coach Insights",
  category: "insights",
  priority: 40,
  build(ctx: DashboardContext): DashboardWidget<InsightsPayload> {
    return {
      id: "insights",
      title: "Coach Insights",
      category: "insights",
      priority: 40,
      payload: {
        insights: ctx.insights,
        count: ctx.insights.length,
      },
      meta: { source: "workspace.coachInsights" },
    };
  },
};

registerDashboardWidget(DEFINITION);
export default DEFINITION;
