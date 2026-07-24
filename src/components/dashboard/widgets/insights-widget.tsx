// Renders the InsightsPayload from the dashboard engine.
import type { InsightsPayload } from "@/lib/dashboard/widgets/insights-widget";
import { DashboardWidget } from "../dashboard-widget";

export interface InsightsWidgetProps {
  title: string;
  payload: InsightsPayload;
}

export function InsightsWidget({ title, payload }: InsightsWidgetProps) {
  return (
    <DashboardWidget
      title={title}
      description={`${payload.count} coach insight${payload.count === 1 ? "" : "s"}`}
    >
      {payload.insights.length === 0 ? (
        <p className="text-sm text-muted-foreground">No insights available.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {payload.insights.map((it) => (
            <li key={it.id} className="flex flex-col gap-1 py-2">
              <p className="text-sm font-medium">{it.title}</p>
              <p className="text-xs text-muted-foreground">{it.summary}</p>
            </li>
          ))}
        </ul>
      )}
    </DashboardWidget>
  );
}
