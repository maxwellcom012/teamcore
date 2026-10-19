import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Bell,
  CalendarClock,
  FileText,
  MailOpen,
  Send,
  PieChart,
  Power,
  PowerOff,
  Play,
  Clock,
} from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { qk } from "@/lib/query-keys";
import {
  dispatchDueNotifications,
  getDispatcherStatus,
  getNotificationsAdminSummary,
} from "@/lib/notifications.functions";
import { usePermissions } from "@/hooks/use-permissions";
import { guardRoute } from "@/lib/module-guard";
import { communicationsHead } from "@/lib/communications.shared";
import { EnablePushCard } from "@/components/mobile-app/enable-push-card";

export const Route = createFileRoute("/_authenticated/notifications/admin")({
  head: () => communicationsHead("Delivery & settings", "Notification schedules, delivery monitoring and device settings."),
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: ["notifications.view", "notifications.manage"],
    }),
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

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

function NotificationsAdminPage() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.notifications.admin(),
    queryFn: () => getNotificationsAdminSummary(),
  });

  const dispatcher = useQuery({
    queryKey: qk.notifications.dispatcher(),
    queryFn: () => getDispatcherStatus(),
  });

  const runDispatcher = useMutation({
    mutationFn: () => dispatchDueNotifications(),
    onSuccess: (r) => {
      toast.success(
        `Dispatcher run: ${r.schedules_processed} schedules · ${r.notifications_created} notifications`,
      );
      qc.invalidateQueries({ queryKey: qk.notifications.all });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Notifications"
        title="Delivery & settings"
        actions={
          canManage ? (
            <Button
              size="sm"
              onClick={() => runDispatcher.mutate(undefined)}
              disabled={runDispatcher.isPending}
            >
              <Play className="mr-1 h-4 w-4" />
              {runDispatcher.isPending ? "Running…" : "Run dispatcher now"}
            </Button>
          ) : null
        }
      />

      <EnablePushCard />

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
              label="Total notifications"
              primary={data.total_notifications}
              secondary="All-time"
            />
            <StatCard
              icon={Send}
              label="Not opened"
              primary={data.sent_count}
              secondary="Inbox records without an open receipt"
            />
            <StatCard
              icon={MailOpen}
              label="Opened"
              primary={data.opened_count}
              secondary="Opened, not necessarily acknowledged"
            />
            <StatCard
              icon={PieChart}
              label="Open rate"
              primary={`${data.open_rate_pct}%`}
              secondary="opened / total"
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
                {data.recent.map((n) => {
                  const recipientName = n.recipient?.name ?? "Unknown recipient";
                  const roles = n.recipient?.roles ?? [];
                  const opened = !!n.opened_at;
                  return (
                    <div
                      key={n.id}
                      className="flex flex-wrap items-start justify-between gap-3 p-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">
                          {n.title}
                          <span className="text-muted-foreground"> — {recipientName}</span>
                        </div>
                        {n.message && (
                          <div className="mt-0.5 truncate text-xs text-muted-foreground">
                            {n.message}
                          </div>
                        )}
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span>{n.type}</span>
                          {n.module_key && <span>· {n.module_key}</span>}
                          {roles.length > 0 && <span>· {roles.join(", ")}</span>}
                          <span>· Sent: {formatDateTime(n.sent_at ?? n.created_at)}</span>
                          <span>· Opened: {formatDateTime(n.opened_at)}</span>
                        </div>
                      </div>
                      <Badge variant={opened ? "default" : "secondary"}>
                        {opened ? `Opened • ${formatDateTime(n.opened_at)}` : "Sent"}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {dispatcher.data && (
            <>
              <section className="flex flex-col gap-3">
                <h2 className="text-lg font-semibold">Dispatcher</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    icon={Power}
                    label="Active schedules"
                    primary={dispatcher.data.active_schedules}
                  />
                  <StatCard
                    icon={PowerOff}
                    label="Disabled schedules"
                    primary={dispatcher.data.disabled_schedules}
                  />
                  <StatCard
                    icon={Bell}
                    label="Notifications today"
                    primary={dispatcher.data.notifications_today}
                  />
                  <StatCard
                    icon={CalendarClock}
                    label="Notifications this week"
                    primary={dispatcher.data.notifications_this_week}
                  />
                  <StatCard
                    icon={PieChart}
                    label="Open rate"
                    primary={`${dispatcher.data.open_rate_pct}%`}
                  />
                  <StatCard
                    icon={Clock}
                    label="Last dispatcher run"
                    primary={formatDateTime(dispatcher.data.last_dispatcher_run_at)}
                  />
                </div>
              </section>

              <section className="flex flex-col gap-3">
                <h2 className="text-lg font-semibold">Recent schedule executions</h2>
                {dispatcher.data.recent_executions.length === 0 ? (
                  <EmptyState
                    icon={CalendarClock}
                    title="No executions yet"
                    description="Run the dispatcher to materialize scheduled notifications."
                  />
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-border bg-card">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/30 text-xs uppercase text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 text-left">Schedule</th>
                          <th className="px-3 py-2 text-left">Template</th>
                          <th className="px-3 py-2 text-left">Recipients</th>
                          <th className="px-3 py-2 text-left">Executed at</th>
                          <th className="px-3 py-2 text-left">Notifications</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {dispatcher.data.recent_executions.map((e) => (
                          <tr key={`${e.schedule_id}:${e.executed_at}`}>
                            <td className="px-3 py-2">{e.schedule_name ?? "—"}</td>
                            <td className="px-3 py-2 text-muted-foreground">
                              {e.template_name ?? "—"}
                            </td>
                            <td className="px-3 py-2">{e.recipients}</td>
                            <td className="px-3 py-2 text-muted-foreground">
                              {formatDateTime(e.executed_at || null)}
                            </td>
                            <td className="px-3 py-2">{e.recipients}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
