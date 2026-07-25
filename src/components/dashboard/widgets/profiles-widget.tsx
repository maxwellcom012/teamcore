// Renders the ProfilesPayload via reusable visualization primitives.
import type { ProfilesPayload } from "@/lib/dashboard/widgets/profiles-widget";
import { DashboardWidget } from "../dashboard-widget";
import { ProfileCard, EmptyState } from "../visualizations";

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
        <EmptyState message="No profiles available." />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {payload.profiles.map((p) => (
            <ProfileCard
              key={p.id}
              title={p.title}
              category={p.category}
              label={p.style}
              description={p.description}
            />
          ))}
        </div>
      )}
    </DashboardWidget>
  );
}
