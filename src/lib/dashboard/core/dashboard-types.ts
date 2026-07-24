// Dashboard Data Engine — Phase 7B.2
//
// Pure type contracts. No logic, no UI, no React.

import type { DashboardContext } from "./dashboard-context";

export type DashboardWidgetCategory =
  | "overview"
  | "metrics"
  | "profiles"
  | "insights"
  | "report"
  | "timeline"
  | "visualization";

export interface DashboardWidgetDefinition<TPayload = unknown, TMeta = Record<string, unknown>> {
  readonly id: string;
  readonly title: string;
  readonly priority: number;
  readonly category: DashboardWidgetCategory;
  build(ctx: DashboardContext): DashboardWidget<TPayload, TMeta> | null;
}

export interface DashboardWidget<TPayload = unknown, TMeta = Record<string, unknown>> {
  id: string;
  title: string;
  category: DashboardWidgetCategory;
  priority: number;
  payload: TPayload;
  meta: TMeta;
}
