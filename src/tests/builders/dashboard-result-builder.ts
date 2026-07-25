// Builder for DashboardResult.

import type { DashboardResult } from "@/lib/dashboard/core/dashboard-result";
import type { DashboardWidget, DashboardWidgetCategory } from "@/lib/dashboard/core/dashboard-types";

export function buildDashboardWidget(
  overrides: Partial<DashboardWidget> = {},
): DashboardWidget {
  return {
    id: "widget_test",
    title: "Test Widget",
    category: "overview" as DashboardWidgetCategory,
    priority: 100,
    payload: {},
    meta: {},
    ...overrides,
  };
}

export function buildDashboardResult(
  overrides: Partial<DashboardResult> = {},
): DashboardResult {
  return {
    widgets: [buildDashboardWidget()],
    generatedAt: new Date().toISOString(),
    workspaceId: "ws_test",
    ...overrides,
  };
}
