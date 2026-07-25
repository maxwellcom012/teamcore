// DashboardWidgetRenderer — the ONLY switch in the Dashboard UI layer.
//
// Receives a DashboardWidget and dispatches to the correct React component
// keyed by widget category. No football logic, no calculations, no
// derivations — it only picks a component and forwards its payload.
//
// Adding a future widget requires:
//   1. Registering the widget in the Dashboard Data Engine.
//   2. Creating one React component under ./widgets/.
//   3. Adding one entry to the RENDERERS table below.
// No other file in this layer should need to change.

import type { ReactNode } from "react";
import type { DashboardWidget } from "@/lib/dashboard/core/dashboard-types";
import { DashboardWidget as WidgetShell } from "./dashboard-widget";
import { OverviewWidget } from "./widgets/overview-widget";
import { MetricsWidget } from "./widgets/metrics-widget";
import { ProfilesWidget } from "./widgets/profiles-widget";
import { InsightsWidget } from "./widgets/insights-widget";
import { ReportWidget } from "./widgets/report-widget";
import { TimelineWidget } from "./widgets/timeline-widget";
import { VisualizationWidget } from "./widgets/visualization-widget";
import type { OverviewPayload } from "@/lib/dashboard/widgets/overview-widget";
import type { MetricsPayload } from "@/lib/dashboard/widgets/metrics-widget";
import type { ProfilesPayload } from "@/lib/dashboard/widgets/profiles-widget";
import type { InsightsPayload } from "@/lib/dashboard/widgets/insights-widget";
import type { ReportPayload } from "@/lib/dashboard/widgets/report-widget";
import type { TimelinePayload } from "@/lib/dashboard/widgets/timeline-widget";
import type { VisualizationPayload } from "@/lib/dashboard/widgets/visualization-widget";

const RENDERERS: Record<string, (w: DashboardWidget) => ReactNode> = {
  overview: (w) => (
    <OverviewWidget title={w.title} payload={w.payload as OverviewPayload} />
  ),
  metrics: (w) => (
    <MetricsWidget title={w.title} payload={w.payload as MetricsPayload} />
  ),
  profiles: (w) => (
    <ProfilesWidget title={w.title} payload={w.payload as ProfilesPayload} />
  ),
  insights: (w) => (
    <InsightsWidget title={w.title} payload={w.payload as InsightsPayload} />
  ),
  report: (w) => (
    <ReportWidget title={w.title} payload={w.payload as ReportPayload} />
  ),
  timeline: (w) => (
    <TimelineWidget title={w.title} payload={w.payload as TimelinePayload} />
  ),
  visualization: (w) => (
    <VisualizationWidget
      title={w.title}
      payload={w.payload as VisualizationPayload}
    />
  ),
};

export interface DashboardWidgetRendererProps {
  widget: DashboardWidget;
}

export function DashboardWidgetRenderer({
  widget,
}: DashboardWidgetRendererProps) {
  const render = RENDERERS[widget.category];
  if (render) return <>{render(widget)}</>;
  return (
    <WidgetShell title={widget.title}>
      <p className="text-sm text-muted-foreground">
        No renderer registered for &ldquo;{widget.category}&rdquo;.
      </p>
    </WidgetShell>
  );
}
