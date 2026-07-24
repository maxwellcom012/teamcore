// Renders the ProfilesPayload from the dashboard engine.
import type { ProfilesPayload } from "@/lib/dashboard/widgets/profiles-widget";
import { DashboardWidget } from "../dashboard-widget";
import { Badge } from "@/components/ui/badge";

export interface ProfilesWidgetProps {
  title: string;
  payload: ProfilesPayload;
}

export function ProfilesWidget({ title, payload }: ProfilesWidgetProps) {
  return (
    <DashboardWidget
      title={title}
      description={`${payload.count} tactical profile${payload.count === 1 ? "" : "s"}`}
    >
      {payload.profiles.length === 0 ? (
        <p className="text-sm text-muted-foreground">No profiles available.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {payload.profiles.map((p) => (
            <li
              key={p.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border/60 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{p.title}</p>
                <p className="text-xs text-muted-foreground">{p.category}</p>
              </div>
              <Badge variant="outline" className="shrink-0">
                {(p as { label?: string }).label ?? p.id}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </DashboardWidget>
  );
}
