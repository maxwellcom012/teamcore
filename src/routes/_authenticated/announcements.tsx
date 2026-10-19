import { Outlet, createFileRoute } from "@tanstack/react-router";
import { guardRoute } from "@/lib/module-guard";
import { NotificationsNav } from "@/components/notifications/notifications-nav";

export const Route = createFileRoute("/_authenticated/announcements")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: ["notifications.view", "notifications.manage"],
    }),
  component: () => <div className="space-y-6"><NotificationsNav /><Outlet /></div>,
});
