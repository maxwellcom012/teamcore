// Renders the MetricsPayload from the dashboard engine.
import type { MetricsPayload } from "@/lib/dashboard/widgets/metrics-widget";
import { DashboardWidget } from "../dashboard-widget";
import { Badge } from "@/components/ui/badge";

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
        <p className="text-sm text-muted-foreground">No metrics available.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {payload.metrics.map((m) => (
            <li
              key={m.metricId}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{m.label}</p>
                <p className="text-xs text-muted-foreground">{m.category}</p>
              </div>
              <Badge variant="secondary" className="shrink-0 font-mono">
                {m.total}
                {typeof m.successRate === "number"
                  ? ` · ${Math.round(m.successRate * 100)}%`
                  : ""}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </DashboardWidget>
  );
}
