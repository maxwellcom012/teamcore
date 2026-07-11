import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { ScheduleForm } from "@/components/notifications/schedule-form";
import {
  getNotificationSchedule,
  updateNotificationSchedule,
} from "@/lib/notifications.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import type {
  NotificationModuleKey,
  NotificationType,
} from "@/lib/notifications.shared";

export const Route = createFileRoute("/_authenticated/notifications/schedules/$id")({
  component: ScheduleDetailPage,
});

function ScheduleDetailPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.notifications.schedule(id),
    queryFn: () => getNotificationSchedule({ data: { id } }),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Notifications"
        title={data?.name ?? "Schedule"}
        description={
          data?.template ? `Template: ${data.template.name}` : "Schedule details"
        }
      />
      {isLoading ? (
        <LoadingRows rows={4} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : data ? (
        <ScheduleForm
          canManage={canManage}
          submitLabel="Save changes"
          initial={{
            name: data.name,
            type: data.type as NotificationType,
            module_key: data.module_key as NotificationModuleKey | null,
            template_id: data.template_id,
            reminder_times: data.reminder_times,
            days_of_week: data.days_of_week,
            timezone: data.timezone,
            is_active: data.is_active,
          }}
          onSubmit={async (v) => {
            await updateNotificationSchedule({ data: { ...v, id } });
            qc.invalidateQueries({ queryKey: qk.notifications.all });
            toast.success("Schedule updated");
          }}
        />
      ) : null}
    </div>
  );
}
