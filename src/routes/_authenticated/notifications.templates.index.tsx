import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileText, Plus, Search } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BulkActionBar,
  BulkDeleteDialog,
  RowCheckbox,
  SelectAllCheckbox,
  runBulkDelete,
  useBulkSelection,
} from "@/components/common/bulk-select";
import { qk } from "@/lib/query-keys";
import {
  deleteNotificationTemplate,
  listNotificationTemplates,
} from "@/lib/notifications.functions";
import { NOTIFICATION_MODULE_KEYS, NOTIFICATION_TYPES } from "@/lib/notifications.shared";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/notifications/templates/")({
  component: TemplatesPage,
});

function TemplatesPage() {
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");

  const [q, setQ] = useState("");
  const [type, setType] = useState<string>("__all");
  const [moduleKey, setModuleKey] = useState<string>("__all");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");

  const filters = {
    q: q || undefined,
    type: type === "__all" ? undefined : type,
    module_key: moduleKey === "__all" ? undefined : moduleKey,
    status,
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.notifications.templates(filters),
    queryFn: () => listNotificationTemplates({ data: filters }),
  });

  const rows = data ?? [];
  const qc = useQueryClient();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const sel = useBulkSelection(rows.map((r) => r.id));
  const bulkDelete = useMutation({
    mutationFn: () =>
      runBulkDelete(sel.selected, (id) => deleteNotificationTemplate({ data: { id } })),
    onSuccess: ({ ok, errors }) => {
      qc.invalidateQueries({ queryKey: qk.notifications.all });
      sel.clear();
      setDeleteOpen(false);
      if (ok > 0) toast.success(`${ok} template${ok > 1 ? "s" : ""} deleted`);
      if (errors.length > 0) toast.error(`${errors.length} could not be deleted: ${errors[0]}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Notifications"
        title="Templates"
        description="Reusable notification templates."
        actions={
          canManage ? (
            <Button asChild size="sm">
              <Link to="/notifications/templates/new">
                <Plus className="mr-1.5 h-4 w-4" /> New template
              </Link>
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search name, key, description"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">All types</SelectItem>
            {NOTIFICATION_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={moduleKey} onValueChange={setModuleKey}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Module" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">All modules</SelectItem>
            {NOTIFICATION_MODULE_KEYS.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <LoadingRows rows={5} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No templates"
          description="Create your first notification template."
        />
      ) : (
        <div className="rounded-lg border border-border bg-card">
          {canManage && (
            <BulkActionBar
              count={sel.count}
              onClear={sel.clear}
              onDelete={() => setDeleteOpen(true)}
            />
          )}
          <Table>
            <TableHeader>
              <TableRow>
                {canManage && (
                  <TableHead className="w-8">
                    <SelectAllCheckbox
                      checked={sel.allSelected}
                      onCheckedChange={sel.toggleAll}
                      label="Select all templates"
                    />
                  </TableHead>
                )}
                <TableHead>Name</TableHead>
                <TableHead>Key</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Module</TableHead>
                <TableHead>Channels</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((t) => (
                <TableRow key={t.id} className="cursor-pointer">
                  {canManage && (
                    <TableCell className="w-8">
                      <RowCheckbox
                        checked={sel.isSelected(t.id)}
                        onCheckedChange={(on) => sel.toggle(t.id, on)}
                        label={`Select ${t.name}`}
                      />
                    </TableCell>
                  )}
                  <TableCell className="font-medium">
                    <Link
                      to="/notifications/templates/$id"
                      params={{ id: t.id }}
                      className="hover:underline"
                    >
                      {t.name}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{t.key}</TableCell>
                  <TableCell className="text-xs">{t.type}</TableCell>
                  <TableCell className="text-xs">{t.module_key ?? "—"}</TableCell>
                  <TableCell className="text-xs">{t.default_channels.join(", ") || "—"}</TableCell>
                  <TableCell>
                    <Badge variant={t.is_active ? "default" : "secondary"}>
                      {t.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <BulkDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        count={sel.count}
        noun="template"
        description="Templates are removed completely. Templates still used by a schedule are skipped."
        pending={bulkDelete.isPending}
        onConfirm={() => bulkDelete.mutate()}
      />
    </div>
  );
}
