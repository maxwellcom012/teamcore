import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, CalendarClock, FileText } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Badge } from "@/components/ui/badge";
import { qk } from "@/lib/query-keys";
import { getNotificationsAdminSummary } from "@/lib/notifications.functions";

export const Route = createFileRoute("/_authenticated/notifications/admin")({
  component: NotificationsAdminPage,
});

function StatCard({
  icon: Icon,
  label,
  primary,
  secondary,
  to,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  primary: number | string;
  secondary?: string;
  to?: "/notifications/templates" | "/notifications/schedules";
}) {
  const content = (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 transition hover:border-primary">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="h-4 w-4" />
        {label}
      </div>
      <div className="text-2xl font-semibold">{primary}</div>
      {secondary && <div className="text-xs text-muted-foreground">{secondary}</div>}
    </div>
  );
  return to ? <Link to={to}>{content}</Link> : content;
}

function NotificationsAdminPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.notifications.admin(),
    queryFn: () => getNotificationsAdminSummary(),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Notifications"
        title="Admin"
        description="Operational overview for notification templates and schedules."
      />

      {isLoading ? (
        <LoadingRows rows={4} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={FileText}
              label="Templates"
              primary={data.templates.total}
              secondary={`${data.templates.active} active`}
              to="/notifications/templates"
            />
            <StatCard
              icon={CalendarClock}
              label="Schedules"
              primary={data.schedules.total}
              secondary={`${data.schedules.active} active`}
              to="/notifications/schedules"
            />
            <StatCard
              icon={Bell}
              label="Notifications today"
              primary={data.notificationsToday}
              secondary="Created since 00:00"
            />
            <StatCard
              icon={Bell}
              label="Recent activity"
              primary={data.recent.length}
              secondary="Latest 10 entries"
            />
          </div>

          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Recent notifications</h2>
            {data.recent.length === 0 ? (
              <EmptyState
                icon={Bell}
                title="No recent notifications"
                description="Notifications will appear here as they are generated."
              />
            ) : (
              <div className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
                {data.recent.map((n) => (
                  <div
                    key={n.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{n.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {n.type}
                        {n.module_key ? ` · ${n.module_key}` : ""} ·{" "}
                        {new Date(n.created_at).toLocaleString()}
                      </div>
                    </div>
                    <Badge variant="secondary">{n.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
