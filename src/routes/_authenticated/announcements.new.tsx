import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { AnnouncementForm } from "@/components/announcements/announcement-form";
import { usePermissions } from "@/hooks/use-permissions";
import { createAnnouncement } from "@/lib/announcements.functions";
import { describeAnnouncementDelivery } from "@/lib/announcements.shared";
import { qk } from "@/lib/query-keys";
import { communicationsHead } from "@/lib/communications.shared";

export const Route = createFileRoute("/_authenticated/announcements/new")({
  head: () => communicationsHead("New club announcement", "Create or schedule a club announcement."),
  component: NewAnnouncementPage,
});

function NewAnnouncementPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Communications"
        title="New announcement"
        description="Compose a message for players or staff."
      />
      <AnnouncementForm
        canManage={canManage}
        submitLabel="Publish"
        initial={{
          title: "",
          body: "",
          audience: "all",
          audience_roles: [],
          is_pinned: false,
          publish: false,
          published_at: null,
          expires_at: null,
        }}
        onSubmit={async (v, publish) => {
          const { id, delivery } = await createAnnouncement({ data: v });
          qc.invalidateQueries({ queryKey: qk.announcements.all });
          const note = describeAnnouncementDelivery(delivery);
          toast.success(
            publish ? "Announcement published" : "Draft saved",
            note ? { description: note } : undefined,
          );
          navigate({ to: "/announcements/$id", params: { id } });
        }}
      />
    </div>
  );
}
