import { createFileRoute } from "@tanstack/react-router";
import { Dumbbell } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const Route = createFileRoute("/_authenticated/corrective-programs")({
  component: () => (
    <PagePlaceholder
      eyebrow="Rehab"
      title="Corrective Programs"
      description="Design and assign individualised corrective exercise programs for injury prevention and rehab."
      icon={Dumbbell}
    />
  ),
});
