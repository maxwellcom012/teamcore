import { createFileRoute } from "@tanstack/react-router";
import { Shield } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const Route = createFileRoute("/_authenticated/users")({
  component: () => (
    <PagePlaceholder
      eyebrow="Administration"
      title="Users & Permissions"
      description="Invite staff, assign roles and manage permissions across the club."
      icon={Shield}
    />
  ),
});
