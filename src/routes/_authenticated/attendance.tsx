import { createFileRoute } from "@tanstack/react-router";
import { CalendarCheck } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const Route = createFileRoute("/_authenticated/attendance")({
  component: () => (
    <PagePlaceholder
      eyebrow="Training"
      title="Attendance"
      description="Track player attendance for training sessions, matches and club events."
      icon={CalendarCheck}
    />
  ),
});
