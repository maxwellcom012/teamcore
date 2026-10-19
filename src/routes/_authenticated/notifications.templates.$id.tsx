import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { TemplateForm } from "@/components/notifications/template-form";
import { getNotificationTemplate, updateNotificationTemplate } from "@/lib/notifications.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import { communicationsHead } from "@/lib/communications.shared";
import type {
  NotificationChannel,
  NotificationModuleKey,
  NotificationType,
} from "@/lib/notifications.shared";

export const Route = createFileRoute("/_authenticated/notifications/templates/$id")({
  head: () => communicationsHead("Edit message template", "Preview and edit reusable club notification templates."),
  component: TemplateDetailPage,
});

function TemplateDetailPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.notifications.template(id),
    queryFn: () => getNotificationTemplate({ data: { id } }),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Notifications"
        title={data?.name ?? "Template"}
        description={data?.description ?? "Template details"}
      />
      {isLoading ? (
        <LoadingRows rows={4} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : data ? (
        <TemplateForm
          canManage={canManage}
          submitLabel="Save changes"
          initial={{
            key: data.key,
            name: data.name,
            description: data.description,
            type: data.type as NotificationType,
            module_key: data.module_key as NotificationModuleKey | null,
            title_template: data.title_template,
            message_template: data.message_template,
            default_channels: data.default_channels as NotificationChannel[],
            supported_variables: data.supported_variables,
            is_active: data.is_active,
          }}
          onSubmit={async (v) => {
            await updateNotificationTemplate({ data: { ...v, id } });
            qc.invalidateQueries({ queryKey: qk.notifications.all });
            toast.success("Template updated");
          }}
        />
      ) : null}
    </div>
  );
}
