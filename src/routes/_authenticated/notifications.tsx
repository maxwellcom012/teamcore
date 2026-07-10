import { createFileRoute } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/notifications")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: ["notifications.view", "notifications.manage"],
    }),
  component: () => (
    <PagePlaceholder
      eyebrow="Alerts"
      title="Notifications"
      description="Review broadcast messages, wellness alerts and system notifications for the club."
      icon={Bell}
    />
  ),
});
