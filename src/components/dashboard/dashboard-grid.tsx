// Generic grid renderer. Iterates DashboardResult.widgets and dispatches each
// widget through a lookup map keyed by category. No football logic here.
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

export interface DashboardGridProps {
  widgets: readonly DashboardWidget[];
}

// Table of registered renderers keyed by widget category. New categories are
// added by extending this table only — DashboardGrid itself stays generic.
const RENDERERS: Record<
  string,
  (w: DashboardWidget) => React.ReactNode
> = {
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

export function DashboardGrid({ widgets }: DashboardGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {widgets.map((w) => {
        const render = RENDERERS[w.category];
        return (
          <div key={w.id} className="min-w-0">
            {render ? (
              render(w)
            ) : (
              <WidgetShell title={w.title}>
                <p className="text-sm text-muted-foreground">
                  No renderer registered for &ldquo;{w.category}&rdquo;.
                </p>
              </WidgetShell>
            )}
          </div>
        );
      })}
    </div>
  );
}
