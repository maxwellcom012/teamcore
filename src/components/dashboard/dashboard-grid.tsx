// Generic responsive widget grid. Knows how to lay out widgets in a
// responsive grid — nothing else. Widget selection is delegated to
// DashboardWidgetRenderer. No football logic, no widget knowledge.

import type { DashboardWidget } from "@/lib/dashboard/core/dashboard-types";
import { DashboardWidgetRenderer } from "./DashboardWidgetRenderer";

export interface DashboardGridProps {
  widgets: readonly DashboardWidget[];
}

export function DashboardGrid({ widgets }: DashboardGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {widgets.map((w) => (
        <div key={w.id} className="min-w-0">
          <DashboardWidgetRenderer widget={w} />
        </div>
      ))}
    </div>
  );
}
