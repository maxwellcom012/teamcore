// Renders the TimelinePayload via reusable visualization primitives.
import type { TimelinePayload } from "@/lib/dashboard/widgets/timeline-widget";
import { DashboardWidget } from "../dashboard-widget";
import { TimelineTable, type TimelineTableColumn } from "../visualizations";
import { Badge } from "@/components/ui/badge";

export interface TimelineWidgetProps {
  title: string;
  payload: TimelinePayload;
}

const COLUMNS: TimelineTableColumn[] = [
  { key: "stage", header: "Stage" },
  { key: "startedAt", header: "Started" },
  { key: "duration", header: "Duration" },
  { key: "status", header: "Status" },
];

export function TimelineWidget({ title, payload }: TimelineWidgetProps) {
  const rows = payload.entries.map((e) => ({
    id: `${e.key}-${e.startedAt}`,
    cells: {
      stage: e.key,
      startedAt: new Date(e.startedAt).toLocaleTimeString(),
      duration: `${e.duration}ms`,
      status: (
        <Badge variant={e.cached ? "secondary" : "outline"}>
          {e.cached ? "cached" : "ran"}
          {e.error ? ` · ${e.error}` : ""}
        </Badge>
      ),
    },
  }));

  return (
    <DashboardWidget
      title={title}
      description={`${payload.entries.length} pipeline stage${payload.entries.length === 1 ? "" : "s"}`}
    >
      <TimelineTable
        columns={COLUMNS}
        rows={rows}
        emptyMessage="No stages recorded."
      />
    </DashboardWidget>
  );
}
