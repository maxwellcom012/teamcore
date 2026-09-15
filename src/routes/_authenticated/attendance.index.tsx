import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarCheck,
  Plus,
  Search,
  Pencil,
  ClipboardCheck,
  Archive,
  Eye,
  CloudOff,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { AttendanceTabs } from "@/components/layout/attendance-tabs";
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
  getMarkingBoard,
  listAttendanceSessions,
  type AttendanceSessionListItem,
} from "@/lib/attendance.functions";
import { qk } from "@/lib/query-keys";
import { SessionTypeBadge } from "@/components/attendance/attendance-badges";
import { usePermissions } from "@/hooks/use-permissions";
import {
  enqueueArchiveSession,
  listLocalSessions,
  removeLocalSession,
} from "@/lib/offline/attendance-outbox";
import { replacePlayersCache } from "@/lib/offline/attendance-outbox";
import { useSyncStatus } from "@/hooks/use-sync-status";

export const Route = createFileRoute("/_authenticated/attendance/")({
  head: () => ({
    meta: [
      { title: "Attendance — SHABANA FC" },
      { name: "description", content: "Record and review player attendance for training sessions and matches." },
      { property: "og:title", content: "Attendance — SHABANA FC" },
      { property: "og:description", content: "Record and review player attendance for training sessions and matches." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AttendanceIndex,
});

type MergedRow = AttendanceSessionListItem & {
  is_local?: boolean;
  is_pending?: boolean;
  is_failed?: boolean;
};

function AttendanceIndex() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("attendance.manage");
  const { online } = useSyncStatus();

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
    // Serve last successful list from persisted cache while offline.
    networkMode: "offlineFirst",
  });

  // Local (unsynced) sessions from IndexedDB
  const localSessionsQuery = useQuery({
    queryKey: ["attendance", "local-sessions"],
    queryFn: () => listLocalSessions(),
    refetchInterval: 2000,
  });

  // Prefetch marking board (players + availability) when online so the
  // marking screen can be opened offline later.
  useEffect(() => {
    if (!online || !canManage) return;
    // Fetch fresh marking-board snapshot using the "next" session or the
    // most recent one; we also cache the raw player list separately.
    const first = data?.[0];
    if (!first) return;
    getMarkingBoard({ data: { sessionId: first.id } })
      .then(async (board) => {
        await replacePlayersCache(
          board.map((p) => ({
            id: p.player_id,
            full_name: p.full_name,
            jersey_number: p.jersey_number,
            primary_position: p.primary_position,
            photo_path: p.photo_path,
            current_availability: p.current_availability,
            cached_at: new Date().toISOString(),
          })),
        );
      })
      .catch(() => {
        /* best-effort */
      });
  }, [online, canManage, data]);

  const archive = useMutation({
    mutationFn: async (row: MergedRow) => {
      if (row.is_local) {
        // Purely local, never synced — just drop it locally.
        await removeLocalSession(row.id);
        return;
      }
      await enqueueArchiveSession(row.id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.attendance.all });
      qc.invalidateQueries({ queryKey: ["attendance", "local-sessions"] });
      qc.invalidateQueries({ queryKey: qk.srpe.all });
      toast.success(online ? "Session archived" : "Archive queued — will sync when online");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Merge: server rows + local-only rows (server rows may already include
  // ex-local rows that were just synced, so dedupe by id).
  const merged: MergedRow[] = useMemo(() => {
    const serverRows = data ?? [];
    const localRows = (localSessionsQuery.data ?? []).filter((s) => s.is_local);
    const seen = new Set(serverRows.map((r) => r.id));
    const localAsListRows: MergedRow[] = localRows
      .filter((s) => !seen.has(s.id))
      .map((s) => ({
        id: s.id,
        session_date: s.session_date,
        session_type: s.session_type,
        title: s.title,
        notes: s.notes,
        created_by: s.created_by,
        created_by_name: s.created_by_name,
        created_at: s.created_at,
        records_count: s.records_count,
        is_local: true,
        is_pending: s.is_pending,
        is_failed: s.is_failed,
      }));

    // Attach pending flags to server rows that still have queued updates.
    const pendingMap = new Map((localSessionsQuery.data ?? []).map((s) => [s.id, s]));
    const serverWithFlags: MergedRow[] = serverRows.map((r) => {
      const p = pendingMap.get(r.id);
      return {
        ...r,
        is_pending: p?.is_pending,
        is_failed: p?.is_failed,
      };
    });

    return [...localAsListRows, ...serverWithFlags].sort((a, b) =>
      b.session_date.localeCompare(a.session_date),
    );
  }, [data, localSessionsQuery.data]);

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
      <AttendanceTabs />

      {!online && (
        <div className="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
          <CloudOff className="h-4 w-4" />
          You are offline. New sessions and attendance changes will be saved locally and synced
          automatically when the connection returns.
        </div>
      )}

      <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        <div className="relative col-span-2 w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by title…"
            className="pl-8"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="w-full sm:w-40">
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
          className="w-full sm:w-40"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="From date"
        />
        <Input
          type="date"
          className="w-full sm:w-40"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          aria-label="To date"
        />
      </div>

      {isLoading && merged.length === 0 ? (
        <LoadingRows rows={6} />
      ) : error && merged.length === 0 ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : merged.length === 0 ? (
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
        <>
        <div className="grid gap-3 sm:hidden">
          {merged.map((s) => (
            <article key={s.id} className="rounded-lg border border-border bg-card p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <Link
                    to="/attendance/$id"
                    params={{ id: s.id }}
                    className="block truncate font-semibold hover:underline"
                  >
                    {s.title}
                  </Link>
                  <p className="mt-1 text-xs text-muted-foreground">{s.session_date} · {s.records_count} records</p>
                </div>
                <SessionTypeBadge type={s.session_type} />
              </div>
              <div className="mt-3 flex items-center gap-2 border-t pt-2">
                <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  Created by {s.created_by_name ?? "—"}
                </p>
                {(s.is_local || s.is_pending) && (
                  <span className={s.is_failed ? "text-xs font-semibold text-destructive" : "text-xs font-semibold text-warning"}>
                    {s.is_failed ? "Failed" : s.is_local ? "Offline" : "Pending"}
                  </span>
                )}
                <Button asChild size="icon" variant="ghost" aria-label={`Open ${s.title}`}>
                  <Link to="/attendance/$id" params={{ id: s.id }}><Eye className="h-4 w-4" /></Link>
                </Button>
                {canManage && (
                  <Button asChild size="icon" variant="ghost" aria-label={`Mark attendance for ${s.title}`}>
                    <Link to="/attendance/$id/mark" params={{ id: s.id }}><ClipboardCheck className="h-4 w-4" /></Link>
                  </Button>
                )}
              </div>
              {canManage && (
                <div className="mt-1 flex justify-end gap-1">
                  <Button asChild size="icon" variant="ghost" aria-label={`Edit ${s.title}`}>
                    <Link to="/attendance/$id/edit" params={{ id: s.id }}><Pencil className="h-4 w-4" /></Link>
                  </Button>
                  <Button size="icon" variant="ghost" aria-label={`Archive ${s.title}`} onClick={() => {
                    if (confirm(`Archive "${s.title}"?`)) archive.mutate(s);
                  }}><Archive className="h-4 w-4" /></Button>
                </div>
              )}
            </article>
          ))}
        </div>
        <div className="hidden rounded-lg border border-border bg-card sm:block">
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
              {merged.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="text-sm">{s.session_date}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Link
                        to="/attendance/$id"
                        params={{ id: s.id }}
                        className="font-medium hover:underline"
                      >
                        {s.title}
                      </Link>
                      {(s.is_local || s.is_pending) && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                            s.is_failed
                              ? "bg-destructive/10 text-destructive"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          }`}
                          title={s.is_failed ? "Sync failed — will retry" : "Pending sync"}
                        >
                          {s.is_failed ? "Failed" : s.is_local ? "Offline" : "Pending"}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <SessionTypeBadge type={s.session_type} />
                  </TableCell>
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
                              if (confirm(`Archive "${s.title}"?`)) archive.mutate(s);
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
        </>
      )}
    </div>
  );
}
