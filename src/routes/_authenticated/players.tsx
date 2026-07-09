import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const Route = createFileRoute("/_authenticated/players")({
  component: () => (
    <PagePlaceholder
      eyebrow="Squad"
      title="Players"
      description="Manage the squad roster, personal details, positions and contract information."
      icon={Users}
    />
  ),
});
