import { createFileRoute } from "@tanstack/react-router";
import { HeartPulse } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const Route = createFileRoute("/_authenticated/wellness")({
  component: () => (
    <PagePlaceholder
      eyebrow="Performance"
      title="Wellness"
      description="Monitor daily wellness check-ins: sleep, fatigue, soreness, stress and mood."
      icon={HeartPulse}
    />
  ),
});
