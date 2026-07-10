import { createFileRoute } from "@tanstack/react-router";
import { HeartPulse } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/wellness")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "wellness",
      permission: ["wellness.view", "wellness.manage"],
    }),
  component: () => (
    <PagePlaceholder
      eyebrow="Performance"
      title="Wellness"
      description="Monitor daily wellness check-ins: sleep, fatigue, soreness, stress and mood."
      icon={HeartPulse}
    />
  ),
});
