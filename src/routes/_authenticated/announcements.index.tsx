import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Megaphone, Plus, Search } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  BulkActionBar,
  BulkDeleteDialog,
  RowCheckbox,
  SelectAllCheckbox,
  runBulkDelete,
  useBulkSelection,
} from "@/components/common/bulk-select";
import {
  deleteAnnouncement,
  listAnnouncements,
  type AnnouncementAudience,
  type AnnouncementStatus,
} from "@/lib/announcements.functions";

export const Route = createFileRoute("/_authenticated/announcements/")({
  head: () => ({meta:[{title:"Club announcements — SHABANA FC"},{name:"description",content:"Manage published club announcements and drafts."},{property:"og:title",content:"Club announcements — SHABANA FC"},{property:"og:description",content:"Manage published club announcements and drafts."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary"}]}),
  component: AnnouncementsListPage,
});

const AUDIENCES: AnnouncementAudience[] = ["all", "players", "staff", "role"];
const STATUSES: AnnouncementStatus[] = ["draft", "published", "archived"];

function statusVariant(s: AnnouncementStatus): "default" | "secondary" | "outline" {
  if (s === "published") return "default";
  if (s === "draft") return "secondary";
  return "outline";
}

function AnnouncementsListPage() {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");
  const canView = hasPermission("notifications.view") || canManage;

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<AnnouncementStatus | "all">("all");
  const [audience, setAudience] = useState<AnnouncementAudience | "all">("all");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const qc = useQueryClient();

  const filters = useMemo(
    () => ({
      search: search.trim() || undefined,
      status: status === "all" ? undefined : status,
      audience: audience === "all" ? undefined : audience,
    }),
    [search, status, audience],
  );

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.announcements.list(filters),
    queryFn: () => listAnnouncements({ data: filters }),
    enabled: canView,
  });

  const rows = data ?? [];
  const sel = useBulkSelection(rows.map((r) => r.id));
  const bulkDelete = useMutation({
    mutationFn: () => runBulkDelete(sel.selected, (id) => deleteAnnouncement({ data: { id } })),
    onSuccess: ({ ok, errors }) => {
      qc.invalidateQueries({ queryKey: qk.announcements.all });
      sel.clear();
      setDeleteOpen(false);
      if (ok > 0) toast.success(`${ok} announcement${ok > 1 ? "s" : ""} deleted`);
      if (errors.length > 0) toast.error(`${errors.length} could not be deleted: ${errors[0]}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Communications"
        title="Announcements"
        description="Club-wide messages for players and staff."
        actions={
          canManage ? (
            <Button size="sm" asChild>
              <Link to="/announcements/new">
                <Plus className="mr-1 h-4 w-4" />
                New announcement
              </Link>
            </Button>
          ) : null
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search title or body…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as AnnouncementStatus | "all")}>
          <SelectTrigger>
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={audience}
          onValueChange={(v) => setAudience(v as AnnouncementAudience | "all")}
        >
          <SelectTrigger>
            <SelectValue placeholder="Audience" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All audiences</SelectItem>
            {AUDIENCES.map((a) => (
              <SelectItem key={a} value={a}>
                {a}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <LoadingRows rows={5} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No announcements"
          description="Create your first announcement to broadcast a message."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          {canManage && (
            <BulkActionBar
              count={sel.count}
              onClear={sel.clear}
              onDelete={() => setDeleteOpen(true)}
            />
          )}
          <table className="w-full text-sm">
            <thead className="bg-muted/30 text-xs uppercase text-muted-foreground">
              <tr>
                {canManage && (
                  <th className="px-3 py-2 text-left">
                    <SelectAllCheckbox
                      checked={sel.allSelected}
                      onCheckedChange={sel.toggleAll}
                      label="Select all announcements"
                    />
                  </th>
                )}
                <th className="px-3 py-2 text-left">Title</th>
                <th className="px-3 py-2 text-left">Audience</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Published</th>
                <th className="px-3 py-2 text-left">Author</th>
                <th className="px-3 py-2 text-left">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className="cursor-pointer hover:bg-muted/40"
                  onClick={() => navigate({ to: "/announcements/$id", params: { id: row.id } })}
                >
                  {canManage && (
                    <td className="px-3 py-2">
                      <RowCheckbox
                        checked={sel.isSelected(row.id)}
                        onCheckedChange={(on) => sel.toggle(row.id, on)}
                        label={`Select ${row.title}`}
                      />
                    </td>
                  )}
                  <td className="px-3 py-2 font-medium">
                    {row.is_pinned && (
                      <span className="mr-1 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] uppercase text-primary">
                        Pinned
                      </span>
                    )}
                    {row.title}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{row.audience}</td>
                  <td className="px-3 py-2">
                    <Badge variant={statusVariant(row.status)}>{row.status}</Badge>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {row.published_at ? new Date(row.published_at).toLocaleString() : "—"}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{row.author_name ?? "—"}</td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {new Date(row.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <BulkDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        count={sel.count}
        noun="announcement"
        description="They are removed completely (not archived). Notifications already sent stay in players' inboxes."
        pending={bulkDelete.isPending}
        onConfirm={() => bulkDelete.mutate()}
      />
    </div>
  );
}
