import { createFileRoute } from "@tanstack/react-router";
import { Trophy } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const Route = createFileRoute("/_authenticated/seasons")({
  component: () => (
    <PagePlaceholder
      eyebrow="Calendar"
      title="Seasons"
      description="Organise the club's seasons, competitions and fixture windows."
      icon={Trophy}
    />
  ),
});
