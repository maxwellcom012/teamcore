// Dashboard Data Engine — Phase 7B.2
//
// Plugin registry. Widgets self-register at module load time. The engine
// never knows widget names or categories directly.

import type { DashboardWidgetDefinition } from "./dashboard-types";

const REGISTRY = new Map<string, DashboardWidgetDefinition>();

export function registerDashboardWidget(def: DashboardWidgetDefinition): void {
  if (!def || !def.id) {
    throw new Error("registerDashboardWidget: definition.id is required");
  }
  if (REGISTRY.has(def.id)) {
    throw new Error(`registerDashboardWidget: duplicate widget id "${def.id}"`);
  }
  REGISTRY.set(def.id, def);
}

export function getDashboardWidget(id: string): DashboardWidgetDefinition | undefined {
  return REGISTRY.get(id);
}

export function hasDashboardWidget(id: string): boolean {
  return REGISTRY.has(id);
}

export function listDashboardWidgets(): DashboardWidgetDefinition[] {
  return Array.from(REGISTRY.values());
}
