import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { AttendanceTabs } from "@/components/layout/attendance-tabs";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SessionTypeBadge } from "@/components/attendance/attendance-badges";
import {
  listArchivedAttendanceSessions,
  restoreAttendanceSession,
} from "@/lib/attendance.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/attendance/archive")({
  component: AttendanceArchive,
  head: () => ({
    meta: [
      { title: "Archived sessions — SHABANA FC" },
      {
        name: "description",
        content: "Restore archived or removed attendance sessions back into the sessions list.",
      },
      { property: "og:title", content: "Archived attendance sessions — SHABANA FC" },
      {
        property: "og:description",
        content: "Restore archived or removed attendance sessions back into the sessions list.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const archiveKey = ["attendance", "archive"] as const;

function AttendanceArchive() {
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("attendance.manage");
  const qc = useQueryClient();

  const { data = [], isLoading } = useQuery({
    queryKey: archiveKey,
    queryFn: () => listArchivedAttendanceSessions({ data: {} }),
    enabled: canManage,
  });

  const restore = useMutation({
    mutationFn: async (ids: string[]) => {
      for (const id of ids) await restoreAttendanceSession({ data: { id } });
      return ids.length;
    },
    onSuccess: (count) => {
      toast.success(count === 1 ? "Session restored" : `${count} sessions restored`);
      qc.invalidateQueries({ queryKey: archiveKey });
      qc.invalidateQueries({ queryKey: qk.attendance.all });
    },
    onError: (err: Error) => toast.error(err.message ?? "Failed to restore"),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Training"
        title="Archive"
        description="Every removed or archived attendance session lives here — restore any of them back into the sessions list."
        actions={
          canManage && data.length > 0 ? (
            <Button
              size="sm"
              disabled={restore.isPending}
              onClick={() => restore.mutate(data.map((s) => s.id))}
            >
              <RotateCcw className="mr-1.5 h-4 w-4" />
              Restore all
            </Button>
          ) : null
        }
      />
      <AttendanceTabs />
      {!canManage ? (
        <div className="rounded-md border p-6 text-sm text-muted-foreground">
          You don't have permission to view archived sessions.
        </div>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Archived</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={5}>Loading…</TableCell>
                </TableRow>
              )}
              {!isLoading && data.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No archived sessions — nothing to restore.
                  </TableCell>
                </TableRow>
              )}
              {data.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="text-sm">{s.session_date}</TableCell>
                  <TableCell className="font-medium">{s.title}</TableCell>
                  <TableCell>
                    <SessionTypeBadge type={s.session_type} />
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(s.deleted_at).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={restore.isPending}
                      onClick={() => restore.mutate([s.id])}
                    >
                      <RotateCcw className="mr-1 h-4 w-4" />
                      Restore
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
