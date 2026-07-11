import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ClipboardCheck, Pencil } from "lucide-react";
import { listSessionSrpe } from "@/lib/srpe.functions";


import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getAttendanceSession,
  getMarkingBoard,
  type AttendanceStatus,
} from "@/lib/attendance.functions";
import { qk } from "@/lib/query-keys";
import {
  AttendanceStatusBadge,
  SessionTypeBadge,
} from "@/components/attendance/attendance-badges";
import { AvailabilityBadge } from "@/components/players/availability-badge";
import { usePermissions } from "@/hooks/use-permissions";
import { CalendarCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/attendance/$id/")({
  component: AttendanceDetailPage,
});

function AttendanceDetailPage() {
  const { id } = Route.useParams();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("attendance.manage");

  const sessionQuery = useQuery({
    queryKey: qk.attendance.detail(id),
    queryFn: () => getAttendanceSession({ data: { id } }),
  });
  const boardQuery = useQuery({
    queryKey: qk.attendance.marking(id),
    queryFn: () => getMarkingBoard({ data: { sessionId: id } }),
  });

  if (sessionQuery.isLoading || boardQuery.isLoading) return <LoadingRows rows={8} />;
  if (sessionQuery.error)
    return (
      <ErrorState
        message={(sessionQuery.error as Error).message}
        reset={() => sessionQuery.refetch()}
      />
    );
  if (boardQuery.error)
    return (
      <ErrorState
        message={(boardQuery.error as Error).message}
        reset={() => boardQuery.refetch()}
      />
    );
  const s = sessionQuery.data;
  const board = boardQuery.data ?? [];
  if (!s) return null;

  const marked = board.filter((b) => b.record);
  const counts: Record<AttendanceStatus, number> = {
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
    injured: 0,
  };
  for (const r of marked) {
    if (r.record) counts[r.record.status] += 1;
  }
  const total = board.length;
  const attendancePct = total > 0 ? Math.round((counts.present / total) * 100) : 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Training"
        title={s.title}
        description={`${s.session_date} · ${s.session_type}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/attendance">
                <ChevronLeft className="mr-1.5 h-4 w-4" /> All sessions
              </Link>
            </Button>
            {canManage && (
              <>
                <Button asChild size="sm">
                  <Link to="/attendance/$id/mark" params={{ id }}>
                    <ClipboardCheck className="mr-1.5 h-4 w-4" /> Mark attendance
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link to="/attendance/$id/edit" params={{ id }}>
                    <Pencil className="mr-1.5 h-4 w-4" /> Edit
                  </Link>
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <SummaryCard label="Present" value={counts.present} tone="emerald" />
        <SummaryCard label="Absent" value={counts.absent} tone="slate" />
        <SummaryCard label="Late" value={counts.late} tone="amber" />
        <SummaryCard label="Excused" value={counts.excused} tone="blue" />
        <SummaryCard label="Injured" value={counts.injured} tone="red" />
        <SummaryCard label="Attendance %" value={`${attendancePct}%`} tone="primary" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-sm">Session information</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <Row label="Title" value={s.title} />
            <Row label="Date" value={s.session_date} />
            <Row label="Type" value={<SessionTypeBadge type={s.session_type} />} />
            <Row
              label="Duration"
              value={
                (s as { duration_minutes: number | null }).duration_minutes
                  ? `${(s as { duration_minutes: number | null }).duration_minutes} min`
                  : "—"
              }
            />
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                Notes
              </div>
              <div className="mt-1 whitespace-pre-wrap text-sm">{s.notes || "—"}</div>
            </div>
          </CardContent>

        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">Attendance records</CardTitle>
          </CardHeader>
          <CardContent>
            {marked.length === 0 ? (
              <EmptyState
                icon={CalendarCheck}
                title="No attendance recorded yet"
                description="Open the marking screen to record attendance."
                action={
                  canManage ? (
                    <Button asChild size="sm">
                      <Link to="/attendance/$id/mark" params={{ id }}>
                        <ClipboardCheck className="mr-1.5 h-4 w-4" /> Mark attendance
                      </Link>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Player</TableHead>
                    <TableHead>Position</TableHead>
                    <TableHead>Availability</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {marked.map((row) => (
                    <TableRow key={row.player_id}>
                      <TableCell>
                        <Link
                          to="/players/$id"
                          params={{ id: row.player_id }}
                          className="hover:underline"
                        >
                          {row.jersey_number != null ? `#${row.jersey_number} ` : ""}
                          {row.full_name}
                        </Link>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {row.primary_position ?? "—"}
                      </TableCell>
                      <TableCell>
                        <AvailabilityBadge state={row.current_availability} />
                      </TableCell>
                      <TableCell>
                        {row.record && <AttendanceStatusBadge status={row.record.status} />}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {row.record?.notes ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <SessionSrpePanel sessionId={id} />
    </div>
  );
}

function SessionSrpePanel({ sessionId }: { sessionId: string }) {
  const { hasAnyPermission, isModuleActive } = usePermissions();
  const canView = hasAnyPermission(["srpe.view", "srpe.manage", "load.view"]);
  const q = useQuery({
    queryKey: qk.srpe.session(sessionId),
    queryFn: () => listSessionSrpe({ data: { sessionId } }),
    enabled: canView && isModuleActive("srpe"),
  });
  if (!canView || !isModuleActive("srpe")) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Session RPE submissions</CardTitle>
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <LoadingRows rows={3} />
        ) : q.error ? (
          <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
        ) : !q.data || q.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No RPE submitted yet for this session.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Player</TableHead>
                <TableHead className="text-right">Duration</TableHead>
                <TableHead className="text-right">RPE</TableHead>
                <TableHead className="text-right">Session load</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {q.data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <Link
                      to="/players/$id"
                      params={{ id: r.player_id }}
                      className="hover:underline"
                    >
                      {r.player_name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {r.duration_minutes} min
                  </TableCell>
                  <TableCell className="text-right font-mono">{r.rpe}</TableCell>
                  <TableCell className="text-right font-mono">
                    {Math.round(r.session_load)}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {r.notes ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}


function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border/40 py-1.5 last:border-0">
      <span className="text-xs uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <span className="text-sm">{value}</span>
    </div>
  );
}

const TONES: Record<string, string> = {
  emerald: "bg-emerald-500/10 text-emerald-700",
  slate: "bg-slate-500/10 text-slate-700",
  amber: "bg-amber-500/10 text-amber-700",
  blue: "bg-blue-500/10 text-blue-700",
  red: "bg-red-500/10 text-red-700",
  primary: "bg-primary/10 text-primary",
};

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone: keyof typeof TONES;
}) {
  return (
    <div className={`rounded-lg border border-border p-3 ${TONES[tone]}`}>
      <div className="text-xs uppercase tracking-wider opacity-80">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}
