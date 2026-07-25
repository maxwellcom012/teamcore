// Renders the ReportPayload via reusable visualization primitives.
import type { ReportPayload } from "@/lib/dashboard/widgets/report-widget";
import { DashboardWidget } from "../dashboard-widget";
import { ReportList, SectionCard, EmptyState } from "../visualizations";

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
        <EmptyState message="No reports available." />
      ) : (
        <div className="flex flex-col gap-3">
          {payload.documents.map((d) => (
            <SectionCard
              key={d.id}
              title={d.title}
              description={d.template}
            >
              <ReportList
                items={d.sections.map((s) => ({
                  id: s.id,
                  title: s.title,
                  badge: s.id,
                }))}
                emptyMessage="No sections in this report."
              />
            </SectionCard>
          ))}
        </div>
      )}
    </DashboardWidget>
  );
}
