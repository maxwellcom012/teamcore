import { createFileRoute } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/players")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: ["players.view", "players.manage"],
    }),
  component: () => (
    <PagePlaceholder
      eyebrow="Squad"
      title="Players"
      description="Manage the squad roster, personal details, positions and contract information."
      icon={Users}
    />
  ),
});
