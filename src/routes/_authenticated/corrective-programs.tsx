import { createFileRoute } from "@tanstack/react-router";
import { Dumbbell } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/corrective-programs")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "corrective",
      permission: ["corrective.view", "corrective.manage"],
    }),
  component: () => (
    <PagePlaceholder
      eyebrow="Rehab"
      title="Corrective Programs"
      description="Design and assign individualised corrective exercise programs for injury prevention and rehab."
      icon={Dumbbell}
    />
  ),
});
