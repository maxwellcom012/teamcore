// Renders the OverviewPayload from the dashboard engine.
import type { OverviewPayload } from "@/lib/dashboard/widgets/overview-widget";
import { DashboardWidget } from "../dashboard-widget";

export interface OverviewWidgetProps {
  title: string;
  payload: OverviewPayload;
}

export function OverviewWidget({ title, payload }: OverviewWidgetProps) {
  const rows: Array<[string, string]> = [
    ["Status", payload.status],
    ["Workspace", payload.workspaceId],
    ["Match", payload.match?.matchId ?? "—"],
    ["Created", new Date(payload.createdAt).toLocaleString()],
    ["Updated", new Date(payload.updatedAt).toLocaleString()],
    ["Generated", new Date(payload.generatedAt).toLocaleString()],
    ["Workspace version", payload.workspaceVersion],
    ["Pipeline version", payload.pipelineVersion],
    ["Schema version", payload.schemaVersion],
  ];
  return (
    <DashboardWidget title={title} description="Analysis workspace snapshot">
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-col">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="truncate text-sm font-medium">{v}</dd>
          </div>
        ))}
      </dl>
    </DashboardWidget>
  );
}
