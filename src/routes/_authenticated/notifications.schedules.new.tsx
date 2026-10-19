import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/common/page-header";
import { ScheduleForm } from "@/components/notifications/schedule-form";
import { createNotificationSchedule } from "@/lib/notifications.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import { communicationsHead } from "@/lib/communications.shared";

export const Route = createFileRoute("/_authenticated/notifications/schedules/new")({
  head: () => communicationsHead("New message schedule", "Create a recurring club notification schedule."),
  component: NewSchedulePage,
});

function NewSchedulePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Notifications"
        title="New schedule"
        description="Configure a scheduled notification run."
      />
      <ScheduleForm
        canManage={canManage}
        submitLabel="Create schedule"
        initial={{
          name: "",
          type: "custom",
          module_key: null,
          template_id: null,
          reminder_times: [],
          days_of_week: [1, 2, 3, 4, 5],
          timezone: null,
          is_active: true,
        }}
        onSubmit={async (v) => {
          const res = await createNotificationSchedule({ data: v });
          qc.invalidateQueries({ queryKey: qk.notifications.all });
          toast.success("Schedule created");
          navigate({ to: "/notifications/schedules/$id", params: { id: res.id } });
        }}
      />
    </div>
  );
}
