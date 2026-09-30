import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCircle2, Film, HeartPulse, RefreshCw } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { qk } from "@/lib/query-keys";
import { markNotificationOpened } from "@/lib/notifications.functions";
import { usePermissions } from "@/hooks/use-permissions";
import { useMyNotifications } from "@/hooks/use-live-notifications";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/notifications/")({
  component: NotificationsPage,
});

type Filter = "unread" | "all";

function NotificationsPage() {
  const qc = useQueryClient();
  const { me } = usePermissions();
  const { items, unreadCount, isLoading, error, refetch, isFetching } = useMyNotifications(!!me);
  const [filter, setFilter] = useState<Filter>("all");

  const markOpened = useMutation({
    mutationFn: (id: string) => markNotificationOpened({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.notifications.all }),
  });

  const markAllOpened = useMutation({
    mutationFn: async () => {
      for (const n of items) {
        if (!n.computed && !n.opened_at) await markNotificationOpened({ data: { id: n.id } });
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.notifications.all }),
  });

  const visible = useMemo(
    () => (filter === "unread" ? items.filter((n) => !n.opened_at) : items),
    [items, filter],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Alerts"
        title="Notifications"
        description="Your reminders, alerts, and club messages — updated as they arrive."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={cn("mr-1 h-4 w-4", isFetching && "animate-spin")} />
              Refresh
            </Button>
            {unreadCount > 0 && (
              <Button
                size="sm"
                onClick={() => markAllOpened.mutate()}
                disabled={markAllOpened.isPending}
              >
                <CheckCircle2 className="mr-1 h-4 w-4" />
                Mark all read
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {(["all", "unread"] as Filter[]).map((key) => (
          <Button
            key={key}
            size="sm"
            variant={filter === key ? "default" : "outline"}
            onClick={() => setFilter(key)}
          >
            {key === "all" ? `All (${items.length})` : `Unread (${unreadCount})`}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <LoadingRows rows={5} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === "unread" ? "Nothing unread" : "No notifications"}
          description="New reminders and alerts will appear here as they arrive."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {visible.map((notification) => (
            <div
              key={notification.id}
              className={cn(
                "flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-start sm:justify-between",
                notification.opened_at ? "border-border" : "border-primary/50",
              )}
            >
              <div className="flex min-w-0 gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent">
                  {notification.type === "wellness_reminder" ? (
                    <HeartPulse className="h-5 w-5 text-primary" />
                  ) : notification.actionHref === "/video-library" ? (
                    <Film className="h-5 w-5 text-primary" />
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
                {notification.actionHref === "/video-library" && (
                  <Button asChild size="sm">
                    <Link to="/video-library">Watch clips</Link>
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
