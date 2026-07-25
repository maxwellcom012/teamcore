// Renders the InsightsPayload via reusable visualization primitives.
import type { InsightsPayload } from "@/lib/dashboard/widgets/insights-widget";
import { DashboardWidget } from "../dashboard-widget";
import { InsightCard, EmptyState } from "../visualizations";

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
        <EmptyState message="No insights available." />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {payload.insights.map((it) => (
            <InsightCard
              key={it.id}
              title={it.title}
              summary={it.summary}
              severity={it.priority}
              tag={it.id}
            />
          ))}
        </div>
      )}
    </DashboardWidget>
  );
}
