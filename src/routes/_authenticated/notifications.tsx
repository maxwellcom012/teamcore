import { createFileRoute } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const Route = createFileRoute("/_authenticated/notifications")({
  component: () => (
    <PagePlaceholder
      eyebrow="Alerts"
      title="Notifications"
      description="Review broadcast messages, wellness alerts and system notifications for the club."
      icon={Bell}
    />
  ),
});
