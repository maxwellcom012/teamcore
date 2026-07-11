import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Plus, Search, Pencil, ClipboardCheck, Archive, Eye } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  archiveAttendanceSession,
  listAttendanceSessions,
} from "@/lib/attendance.functions";
import { qk } from "@/lib/query-keys";
import { SessionTypeBadge } from "@/components/attendance/attendance-badges";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/attendance/")({
  component: AttendanceIndex,
});

function AttendanceIndex() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("attendance.manage");

  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const filters = useMemo(
    () => ({ q, type, fromDate: fromDate || undefined, toDate: toDate || undefined }),
    [q, type, fromDate, toDate],
  );

  const { me } = usePermissions();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.attendance.list(filters),
    queryFn: () => listAttendanceSessions({ data: filters }),
    enabled: !!me,
  });

  const archive = useMutation({
    mutationFn: (id: string) => archiveAttendanceSession({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.attendance.all });

      qc.invalidateQueries({ queryKey: qk.srpe.all });
      toast.success("Session archived");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Training"
        title="Attendance"
        description="Track player attendance for training sessions and matches."
        actions={
          canManage ? (
            <Button size="sm" onClick={() => navigate({ to: "/attendance/new" })}>
              <Plus className="mr-1.5 h-4 w-4" /> New session
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by title…"
            className="pl-8"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="training">Training</SelectItem>
            <SelectItem value="match">Match</SelectItem>
          </SelectContent>
        </Select>
        <Input
          type="date"
          className="w-40"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="From date"
        />
        <Input
          type="date"
          className="w-40"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          aria-label="To date"
        />
      </div>

      {isLoading ? (
        <LoadingRows rows={6} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : (data ?? []).length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No attendance sessions found"
          description="Create your first attendance session to start recording."
          action={
            canManage ? (
              <Button size="sm" onClick={() => navigate({ to: "/attendance/new" })}>
                <Plus className="mr-1.5 h-4 w-4" /> New session
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Records</TableHead>
                <TableHead>Created by</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data ?? []).map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="text-sm">{s.session_date}</TableCell>
                  <TableCell>
                    <Link
                      to="/attendance/$id"
                      params={{ id: s.id }}
                      className="font-medium hover:underline"
                    >
                      {s.title}
                    </Link>
                  </TableCell>
                  <TableCell><SessionTypeBadge type={s.session_type} /></TableCell>
                  <TableCell className="text-sm">{s.records_count}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {s.created_by_name ?? "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button asChild size="sm" variant="ghost">
                        <Link to="/attendance/$id" params={{ id: s.id }}>
                          <Eye className="h-4 w-4" />
                        </Link>
                      </Button>
                      {canManage && (
                        <>
                          <Button asChild size="sm" variant="ghost">
                            <Link to="/attendance/$id/mark" params={{ id: s.id }}>
                              <ClipboardCheck className="h-4 w-4" />
                            </Link>
                          </Button>
                          <Button asChild size="sm" variant="ghost">
                            <Link to="/attendance/$id/edit" params={{ id: s.id }}>
                              <Pencil className="h-4 w-4" />
                            </Link>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              if (confirm(`Archive "${s.title}"?`)) archive.mutate(s.id);
                            }}
                          >
                            <Archive className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                    </div>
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
