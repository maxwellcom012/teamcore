// Dashboard Data Engine — Phase 7B.2
//
// Output contract of runDashboard().

import type { DashboardWidget } from "./dashboard-types";

export interface DashboardResult {
  widgets: DashboardWidget[];
  generatedAt: string;   // ISO
  workspaceId: string;
}
