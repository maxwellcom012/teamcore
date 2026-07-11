import { createFileRoute, Outlet } from "@tanstack/react-router";
import { NotificationsNav } from "@/components/notifications/notifications-nav";

export const Route = createFileRoute("/_authenticated/notifications")({
  component: () => (
    <div className="flex flex-col gap-4">
      <NotificationsNav />
      <Outlet />
    </div>
  ),
});
