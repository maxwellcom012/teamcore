// Renders the OverviewPayload via reusable visualization primitives.
import type { OverviewPayload } from "@/lib/dashboard/widgets/overview-widget";
import { DashboardWidget } from "../dashboard-widget";
import { MetricGrid, MetricCard } from "../visualizations";

export interface OverviewWidgetProps {
  title: string;
  payload: OverviewPayload;
}

export function OverviewWidget({ title, payload }: OverviewWidgetProps) {
  const tiles: Array<{ label: string; value: string; hint?: string }> = [
    { label: "Status", value: payload.status },
    { label: "Workspace", value: payload.workspaceId },
    { label: "Match", value: payload.match?.matchId ?? "—" },
    {
      label: "Created",
      value: new Date(payload.createdAt).toLocaleString(),
    },
    {
      label: "Updated",
      value: new Date(payload.updatedAt).toLocaleString(),
    },
    {
      label: "Generated",
      value: new Date(payload.generatedAt).toLocaleString(),
    },
    { label: "Workspace version", value: payload.workspaceVersion },
    { label: "Pipeline version", value: payload.pipelineVersion },
    { label: "Schema version", value: payload.schemaVersion },
  ];

  return (
    <DashboardWidget title={title} description="Analysis workspace snapshot">
      <MetricGrid columns={3}>
        {tiles.map((t) => (
          <MetricCard key={t.label} label={t.label} value={t.value} hint={t.hint} />
        ))}
      </MetricGrid>
    </DashboardWidget>
  );
}
