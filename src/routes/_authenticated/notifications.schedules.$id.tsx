import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { ScheduleForm } from "@/components/notifications/schedule-form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getNotificationSchedule,
  previewNotificationSchedule,
  updateNotificationSchedule,
} from "@/lib/notifications.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import { communicationsHead } from "@/lib/communications.shared";
import {
  computeNextExecution,
  computePreviousOccurrence,
  type NotificationModuleKey,
  type NotificationType,
} from "@/lib/notifications.shared";

export const Route = createFileRoute("/_authenticated/notifications/schedules/$id")({
  head: () => communicationsHead("Edit message schedule", "Review reminder audiences, frequency and delivery settings."),
  component: ScheduleDetailPage,
});

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

function ScheduleDetailPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");
  const [previewOpen, setPreviewOpen] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.notifications.schedule(id),
    queryFn: () => getNotificationSchedule({ data: { id } }),
  });

  const preview = useQuery({
    queryKey: qk.notifications.preview(id),
    queryFn: () => previewNotificationSchedule({ data: { scheduleId: id } }),
    enabled: previewOpen,
  });

  const { lastExecuted, nextExecution } = useMemo(() => {
    if (!data) return { lastExecuted: null as Date | null, nextExecution: null as Date | null };
    const now = new Date();
    return {
      lastExecuted: computePreviousOccurrence(data.reminder_times, data.days_of_week, now),
      nextExecution: computeNextExecution(data.reminder_times, data.days_of_week, now),
    };
  }, [data]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Notifications"
        title={data?.name ?? "Schedule"}
        description={data?.template ? `Template: ${data.template.name}` : "Schedule details"}
        actions={
          <Button variant="outline" size="sm" onClick={() => setPreviewOpen(true)}>
            <Eye className="mr-1 h-4 w-4" />
            Preview
          </Button>
        }
      />
      {isLoading ? (
        <LoadingRows rows={4} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : data ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg border border-border bg-card p-4">
              <div className="text-xs uppercase text-muted-foreground">Last executed</div>
              <div className="mt-1 text-sm font-medium">
                {formatDateTime(lastExecuted?.toISOString() ?? null)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-4">
              <div className="text-xs uppercase text-muted-foreground">Next execution</div>
              <div className="mt-1 text-sm font-medium">
                {formatDateTime(nextExecution?.toISOString() ?? null)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card p-4">
              <div className="text-xs uppercase text-muted-foreground">Status</div>
              <div className="mt-1 text-sm font-medium">
                {data.is_active ? "Active" : "Disabled"}
              </div>
            </div>
          </section>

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
        </>
      ) : null}

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Schedule preview</DialogTitle>
            <DialogDescription>
              Estimated audience and sample notifications for the next execution.
            </DialogDescription>
          </DialogHeader>
          {preview.isLoading ? (
            <LoadingRows rows={3} />
          ) : preview.error ? (
            <ErrorState
              message={(preview.error as Error).message}
              reset={() => preview.refetch()}
            />
          ) : preview.data ? (
            <div className="flex flex-col gap-3 text-sm">
              <div>
                <span className="text-muted-foreground">Estimated recipients: </span>
                <span className="font-medium">{preview.data.estimated_recipients}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Next execution: </span>
                <span className="font-medium">
                  {formatDateTime(preview.data.schedule.next_execution_at)}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-xs uppercase text-muted-foreground">Sample notifications</div>
                {preview.data.sample_notifications.length === 0 ? (
                  <div className="text-muted-foreground">No recipients matched.</div>
                ) : (
                  <div className="flex flex-col divide-y divide-border rounded-md border border-border">
                    {preview.data.sample_notifications.map((s) => (
                      <div key={s.recipient_user_id} className="p-2">
                        <div className="font-medium">{s.title}</div>
                        {s.message && (
                          <div className="text-xs text-muted-foreground">{s.message}</div>
                        )}
                        <div className="mt-1 text-xs text-muted-foreground">
                          → {s.recipient_name ?? s.recipient_user_id}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
