// Renders the VisualizationPayload via reusable visualization primitives.
// Presentation only — never computes, never fabricates football data.
//
// When map references are present in the payload, wire the reusable
// FootballPitch shell + PitchLegend to visualize them. Layer data
// (heatmap cells, passes, shots, etc.) is NOT synthesized here: layers
// are rendered only when the payload actually provides their data.
// Missing payloads render <EmptyState /> as required by Phase 8C.1.

import type {
  VisualizationPayload,
  VisualizationReference,
} from "@/lib/dashboard/widgets/visualization-widget";
import { DashboardWidget } from "../dashboard-widget";
import { SectionCard, ReportList, EmptyState } from "../visualizations";
import { FootballPitch, PitchLegend } from "../football";
import type { PitchLegendItem } from "../football";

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

function mapsToLegend(maps: VisualizationReference[]): PitchLegendItem[] {
  return maps.map((m) => ({
    id: m.id,
    label: m.title ?? m.id,
    color: "hsl(var(--primary))",
    shape: "square",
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
            {payload.maps.length === 0 ? (
              <EmptyState message="No maps available." />
            ) : (
              <div className="flex flex-col gap-3">
                <FootballPitch ariaLabel="Visualization maps pitch" />
                <PitchLegend items={mapsToLegend(payload.maps)} />
                <ReportList
                  items={refItems(payload.maps)}
                  emptyMessage="No maps available."
                />
              </div>
            )}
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
