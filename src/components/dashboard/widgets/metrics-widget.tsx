// Renders the MetricsPayload via reusable visualization primitives.
import type { MetricsPayload } from "@/lib/dashboard/widgets/metrics-widget";
import { DashboardWidget } from "../dashboard-widget";
import { MetricGrid, MetricCard, EmptyState } from "../visualizations";

export interface MetricsWidgetProps {
  title: string;
  payload: MetricsPayload;
}

export function MetricsWidget({ title, payload }: MetricsWidgetProps) {
  return (
    <DashboardWidget
      title={title}
      description={`${payload.count} metric${payload.count === 1 ? "" : "s"}`}
    >
      {payload.metrics.length === 0 ? (
        <EmptyState message="No metrics available." />
      ) : (
        <MetricGrid columns={3}>
          {payload.metrics.map((m) => (
            <MetricCard
              key={m.metricId}
              label={m.label}
              value={m.total}
              hint={m.category}
              badge={
                typeof m.successRate === "number"
                  ? `${Math.round(m.successRate * 100)}%`
                  : undefined
              }
            />
          ))}
        </MetricGrid>
      )}
    </DashboardWidget>
  );
}
