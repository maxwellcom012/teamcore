// Renders the VisualizationPayload via reusable visualization primitives.
// Reference-only listing; never renders visualizations themselves.
import type {
  VisualizationPayload,
  VisualizationReference,
} from "@/lib/dashboard/widgets/visualization-widget";
import { DashboardWidget } from "../dashboard-widget";
import { SectionCard, ReportList, EmptyState } from "../visualizations";

export interface VisualizationWidgetProps {
  title: string;
  payload: VisualizationPayload;
}

function refItems(items: VisualizationReference[]) {
  return items.map((r) => ({
    id: `${r.kind}:${r.id}`,
    title: r.title ?? r.id,
    badge: r.kind,
  }));
}

export function VisualizationWidget({
  title,
  payload,
}: VisualizationWidgetProps) {
  const isEmpty =
    payload.maps.length === 0 &&
    payload.reports.length === 0 &&
    payload.templates.length === 0;

  return (
    <DashboardWidget
      title={title}
      description="Available visualization references"
    >
      {isEmpty ? (
        <EmptyState message="No visualization references available." />
      ) : (
        <div className="flex flex-col gap-3">
          <SectionCard title={`Maps (${payload.maps.length})`}>
            <ReportList
              items={refItems(payload.maps)}
              emptyMessage="No maps available."
            />
          </SectionCard>
          <SectionCard title={`Report sections (${payload.reports.length})`}>
            <ReportList
              items={refItems(payload.reports)}
              emptyMessage="No report sections available."
            />
          </SectionCard>
          <SectionCard title={`Report templates (${payload.templates.length})`}>
            <ReportList
              items={refItems(payload.templates)}
              emptyMessage="No templates available."
            />
          </SectionCard>
        </div>
      )}
    </DashboardWidget>
  );
}
