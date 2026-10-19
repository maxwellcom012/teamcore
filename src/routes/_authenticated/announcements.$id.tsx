import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Badge } from "@/components/ui/badge";
import { AnnouncementForm } from "@/components/announcements/announcement-form";
import { usePermissions } from "@/hooks/use-permissions";
import {
  archiveAnnouncement,
  getAnnouncement,
  updateAnnouncement,
} from "@/lib/announcements.functions";
import { describeAnnouncementDelivery } from "@/lib/announcements.shared";
import { qk } from "@/lib/query-keys";
import { communicationsHead } from "@/lib/communications.shared";

export const Route = createFileRoute("/_authenticated/announcements/$id")({
  head: () => communicationsHead("Club announcement details", "Review and edit a club announcement."),
  component: AnnouncementDetailPage,
});

function AnnouncementDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.announcements.detail(id),
    queryFn: () => getAnnouncement({ data: { id } }),
  });

  const archive = useMutation({
    mutationFn: () => archiveAnnouncement({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.announcements.all });
      toast.success("Announcement archived");
      navigate({ to: "/announcements" });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Communications"
        title={data?.title ?? "Announcement"}
        description={
          data
            ? `${data.audience} · ${data.status}${
                data.published_at
                  ? ` · Published ${new Date(data.published_at).toLocaleString()}`
                  : ""
              }`
            : "Announcement details"
        }
        actions={data ? <Badge>{data.status}</Badge> : null}
      />
      {isLoading ? (
        <LoadingRows rows={4} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : data ? (
        <>
          <div className="grid gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="text-xs uppercase text-muted-foreground">Author</div>
              <div className="mt-1 font-medium">{data.author_name ?? "—"}</div>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="text-xs uppercase text-muted-foreground">Created</div>
              <div className="mt-1 font-medium">{new Date(data.created_at).toLocaleString()}</div>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="text-xs uppercase text-muted-foreground">Published</div>
              <div className="mt-1 font-medium">
                {data.published_at ? new Date(data.published_at).toLocaleString() : "—"}
              </div>
            </div>
          </div>

          <AnnouncementForm
            canManage={canManage && data.status !== "archived"}
            submitLabel={data.status === "published" ? "Update" : "Publish"}
            isArchived={data.status === "archived"}
            archiving={archive.isPending}
            onArchive={() => archive.mutate()}
            initial={{
              title: data.title,
              body: data.body,
              audience: data.audience,
              audience_roles: data.audience_roles,
              is_pinned: data.is_pinned,
              publish: !!data.published_at,
              published_at: data.published_at,
              expires_at: data.expires_at,
            }}
            onSubmit={async (v, publish) => {
              const res = await updateAnnouncement({ data: { ...v, id } });
              qc.invalidateQueries({ queryKey: qk.announcements.all });
              const note = describeAnnouncementDelivery(res.delivery);
              toast.success(
                publish ? "Announcement updated" : "Reverted to draft",
                note ? { description: note } : undefined,
              );
              refetch();
            }}
          />
        </>
      ) : null}
    </div>
  );
}
