// Renders the VisualizationPayload from the dashboard engine.
// Reference-only listing; never renders the visualizations themselves.
import type {
  VisualizationPayload,
  VisualizationReference,
} from "@/lib/dashboard/widgets/visualization-widget";
import { DashboardWidget } from "../dashboard-widget";
import { Badge } from "@/components/ui/badge";

export interface VisualizationWidgetProps {
  title: string;
  payload: VisualizationPayload;
}

function RefList({
  label,
  items,
}: {
  label: string;
  items: VisualizationReference[];
}) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label} ({items.length})
      </h3>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">None available.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {items.map((r) => (
            <li key={`${r.kind}:${r.id}`}>
              <Badge variant="outline" className="font-mono">
                {r.title ?? r.id}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function VisualizationWidget({
  title,
  payload,
}: VisualizationWidgetProps) {
  return (
    <DashboardWidget title={title} description="Available visualization references">
      <div className="flex flex-col gap-4">
        <RefList label="Maps" items={payload.maps} />
        <RefList label="Report sections" items={payload.reports} />
        <RefList label="Report templates" items={payload.templates} />
      </div>
    </DashboardWidget>
  );
}
