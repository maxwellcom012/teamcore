import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const Route = createFileRoute("/_authenticated/site-settings")({
  component: () => (
    <PagePlaceholder
      eyebrow="Administration"
      title="Site Settings"
      description="Configure club identity, branding, defaults and platform preferences."
      icon={Settings}
    />
  ),
});
