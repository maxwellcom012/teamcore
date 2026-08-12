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
import { AttendanceStatusBadge, SessionTypeBadge } from "@/components/attendance/attendance-badges";
import { AvailabilityBadge } from "@/components/players/availability-badge";
import { usePermissions } from "@/hooks/use-permissions";
import { CalendarCheck, CloudOff } from "lucide-react";
import {
  getLocalSession,
  isLocalId,
  resolveSessionAlias,
  listCachedPlayers,
  listLocalRecords,
} from "@/lib/offline/attendance-outbox";
import type { SessionLiveState } from "@/lib/attendance-timer.functions";
import { formatElapsed } from "@/components/attendance/session-timer-dock";
import { Badge } from "@/components/ui/badge";
import { SessionTimeAdjustDialog } from "@/components/attendance/session-time-adjust-dialog";

function formatClock(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString([], {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const STATE_LABEL: Record<SessionLiveState, string> = {
  not_started: "Not started",
  running: "Live",
  paused: "Paused",
  ended: "Completed",
};

function SessionStateLabel({ state }: { state: SessionLiveState }) {
  return (
    <Badge variant={state === "running" ? "default" : state === "ended" ? "secondary" : "outline"}>
      {STATE_LABEL[state]}
    </Badge>
  );
}

export const Route = createFileRoute("/_authenticated/attendance/$id/")({
  component: AttendanceDetailPage,
});

function AttendanceDetailPage() {
  const { id: routeId } = Route.useParams();
  const id = resolveSessionAlias(routeId);
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("attendance.manage");
  const isLocal = isLocalId(id);

  const sessionQuery = useQuery({
    queryKey: qk.attendance.detail(id),
    queryFn: async () => {
      if (isLocal) {
        const s = await getLocalSession(id);
        if (!s) throw new Error("Local session not found");
        return s;
      }
      try {
        return await getAttendanceSession({ data: { id } });
      } catch (err) {
        const cached = await getLocalSession(id);
        if (cached) return cached;
        throw err;
      }
    },
    networkMode: "offlineFirst",
  });
  const boardQuery = useQuery({
    queryKey: qk.attendance.marking(id),
    queryFn: async () => {
      if (!isLocal) {
        try {
          return await getMarkingBoard({ data: { sessionId: id } });
        } catch {
          /* fall through */
        }
      }
      const [players, localRecs] = await Promise.all([listCachedPlayers(), listLocalRecords(id)]);
      const recMap = new Map(localRecs.map((r) => [r.player_id, r]));
      return players.map((p) => ({
        player_id: p.id,
        full_name: p.full_name,
        jersey_number: p.jersey_number,
        primary_position: p.primary_position,
        photo_path: p.photo_path,
        current_availability: p.current_availability,
        record: recMap.get(p.id)
          ? {
              id: `local-${p.id}`,
              session_id: id,
              player_id: p.id,
              status: recMap.get(p.id)!.status as AttendanceStatus,
              injury_id: null,
              injury_notes: null,
              notes: recMap.get(p.id)!.notes,
              marked_by: null,
              marked_at: recMap.get(p.id)!.marked_at,
            }
          : null,
      }));
    },
    networkMode: "offlineFirst",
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

  const raw = s as {
    live_state?: SessionLiveState;
    started_at?: string | null;
    ended_at?: string | null;
    accumulated_seconds?: number | null;
    duration_minutes?: number | null;
  };
  const live = {
    live_state: raw.live_state ?? ("not_started" as SessionLiveState),
    started_at: raw.started_at ?? null,
    ended_at: raw.ended_at ?? null,
    duration_minutes: raw.duration_minutes ?? null,
    elapsed_seconds: raw.accumulated_seconds ?? 0,
  };

  const timing = live;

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
                {!isLocal && (
                  <SessionTimeAdjustDialog
                    sessionId={id}
                    startedAt={timing.started_at}
                    endedAt={timing.ended_at}
                    durationMinutes={timing.duration_minutes}
                    sessionDate={s.session_date}
                  />
                )}
              </>
            )}
          </div>
        }
      />

      {isLocal && (
        <div className="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
          <CloudOff className="h-4 w-4" />
          This session was created offline and hasn't synced yet. It will appear on the server once
          the connection returns.
        </div>
      )}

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
            <Row label="Session state" value={<SessionStateLabel state={live.live_state} />} />
            <Row label="Started at" value={formatClock(live.started_at)} />
            <Row label="Ended at" value={formatClock(live.ended_at)} />
            <Row
              label="Measured duration"
              value={
                live.live_state === "not_started"
                  ? (live.duration_minutes ? `${live.duration_minutes} min` : "not timed yet")
                  : `${Math.round(live.elapsed_seconds / 60)} min (${formatElapsed(live.elapsed_seconds)})`
              }
            />
            <Row
              label="Used for sRPE load"
              value={live.duration_minutes ? `${live.duration_minutes} min` : "—"}
            />
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Notes</div>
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

      {!isLocal && <SessionSrpePanel sessionId={id} />}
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
          <p className="text-sm text-muted-foreground">No RPE submitted yet for this session.</p>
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
                  <TableCell className="text-right font-mono">{r.duration_minutes} min</TableCell>
                  <TableCell className="text-right font-mono">{r.rpe}</TableCell>
                  <TableCell className="text-right font-mono">
                    {Math.round(r.session_load)}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{r.notes ?? "—"}</TableCell>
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
      <span className="text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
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
