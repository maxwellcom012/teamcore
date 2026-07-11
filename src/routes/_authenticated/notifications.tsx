import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCircle2, HeartPulse } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { qk } from "@/lib/query-keys";
import { listMyNotifications, markNotificationOpened } from "@/lib/notifications.functions";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/notifications")({
  component: NotificationsPage,
});

function NotificationsPage() {
  const qc = useQueryClient();
  const { me } = usePermissions();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.notifications.mine,
    queryFn: () => listMyNotifications(),
    enabled: !!me,
  });

  const markOpened = useMutation({
    mutationFn: (id: string) => markNotificationOpened({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.notifications.all }),
  });

  const notifications = data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Alerts"
        title="Notifications"
        description="Your reminders, alerts, and club messages."
      />

      {isLoading ? (
        <LoadingRows rows={5} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description="New reminders and alerts will appear here."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {notifications.map((notification) => (
            <div
              key={notification.id}
              className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="flex gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent">
                  {notification.type === "wellness_reminder" ? (
                    <HeartPulse className="h-5 w-5 text-primary" />
                  ) : (
                    <Bell className="h-5 w-5 text-primary" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">{notification.title}</h2>
                    {!notification.opened_at && <Badge variant="secondary">New</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{notification.message}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {new Date(notification.created_at).toLocaleString()}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 sm:justify-end">
                {notification.actionHref === "/wellness/today" && (
                  <Button asChild size="sm">
                    <Link to="/wellness/today">Open check-in</Link>
                  </Button>
                )}
                {!notification.computed && !notification.opened_at && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Mark as read"
                    onClick={() => markOpened.mutate(notification.id)}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
