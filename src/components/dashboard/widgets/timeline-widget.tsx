// Renders the TimelinePayload from the dashboard engine.
import type { TimelinePayload } from "@/lib/dashboard/widgets/timeline-widget";
import { DashboardWidget } from "../dashboard-widget";
import { Badge } from "@/components/ui/badge";

export interface TimelineWidgetProps {
  title: string;
  payload: TimelinePayload;
}

export function TimelineWidget({ title, payload }: TimelineWidgetProps) {
  return (
    <DashboardWidget
      title={title}
      description={`${payload.entries.length} pipeline stage${payload.entries.length === 1 ? "" : "s"}`}
    >
      {payload.entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">No stages recorded.</p>
      ) : (
        <ol className="flex flex-col divide-y divide-border">
          {payload.entries.map((e) => (
            <li
              key={`${e.key}-${e.startedAt}`}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{e.key}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(e.startedAt).toLocaleTimeString()} · {e.duration}ms
                  {e.error ? ` · ${e.error}` : ""}
                </p>
              </div>
              <Badge
                variant={e.cached ? "secondary" : "outline"}
                className="shrink-0"
              >
                {e.cached ? "cached" : "ran"}
              </Badge>
            </li>
          ))}
        </ol>
      )}
    </DashboardWidget>
  );
}
