// metrics widget — projection of workspace.analytics.metrics.

import { registerDashboardWidget } from "../core/dashboard-registry";
import type { DashboardContext } from "../core/dashboard-context";
import type { DashboardWidget, DashboardWidgetDefinition } from "../core/dashboard-types";
import type { MetricResult } from "@/lib/analytics/core/metric-result";

export interface MetricsPayload {
  metrics: readonly MetricResult[];
  count: number;
}

const DEFINITION: DashboardWidgetDefinition<MetricsPayload> = {
  id: "metrics",
  title: "Metrics",
  category: "metrics",
  priority: 20,
  build(ctx: DashboardContext): DashboardWidget<MetricsPayload> {
    return {
      id: "metrics",
      title: "Metrics",
      category: "metrics",
      priority: 20,
      payload: {
        metrics: ctx.metrics,
        count: ctx.metrics.length,
      },
      meta: { source: "workspace.analytics" },
    };
  },
};

registerDashboardWidget(DEFINITION);
export default DEFINITION;
