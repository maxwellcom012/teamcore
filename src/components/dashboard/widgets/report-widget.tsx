// Renders the ReportPayload from the dashboard engine.
import type { ReportPayload } from "@/lib/dashboard/widgets/report-widget";
import { DashboardWidget } from "../dashboard-widget";
import { Badge } from "@/components/ui/badge";

export interface ReportWidgetProps {
  title: string;
  payload: ReportPayload;
}

export function ReportWidget({ title, payload }: ReportWidgetProps) {
  return (
    <DashboardWidget
      title={title}
      description={`${payload.count} report document${payload.count === 1 ? "" : "s"}`}
    >
      {payload.documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No reports available.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {payload.documents.map((d) => (
            <li
              key={d.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2"
            >
              <p className="truncate text-sm font-medium">{d.title}</p>
              <Badge variant="secondary" className="shrink-0 font-mono">
                {d.id}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </DashboardWidget>
  );
}
