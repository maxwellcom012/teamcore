import { createFileRoute } from "@tanstack/react-router";
import { CalendarCheck } from "lucide-react";
import { PagePlaceholder } from "@/components/layout/page-placeholder";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/attendance")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "attendance",
      permission: ["attendance.view", "attendance.manage"],
    }),
  component: () => (
    <PagePlaceholder
      eyebrow="Training"
      title="Attendance"
      description="Track player attendance for training sessions, matches and club events."
      icon={CalendarCheck}
    />
  ),
});
