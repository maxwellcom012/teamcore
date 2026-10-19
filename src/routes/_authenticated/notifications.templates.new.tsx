import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/common/page-header";
import { TemplateForm } from "@/components/notifications/template-form";
import { createNotificationTemplate } from "@/lib/notifications.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import { communicationsHead } from "@/lib/communications.shared";

export const Route = createFileRoute("/_authenticated/notifications/templates/new")({
  head: () => communicationsHead("New message template", "Create a club notification template with live preview."),
  component: NewTemplatePage,
});

function NewTemplatePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Notifications"
        title="New template"
        description="Create a reusable notification template."
      />
      <TemplateForm
        canManage={canManage}
        submitLabel="Create template"
        initial={{
          key: "",
          name: "",
          description: null,
          type: "custom",
          module_key: null,
          title_template: "",
          message_template: "",
          default_channels: ["inapp"],
          supported_variables: [],
          is_active: true,
        }}
        onSubmit={async (v) => {
          const res = await createNotificationTemplate({ data: v });
          qc.invalidateQueries({ queryKey: qk.notifications.all });
          toast.success("Template created");
          navigate({ to: "/notifications/templates/$id", params: { id: res.id } });
        }}
      />
    </div>
  );
}
