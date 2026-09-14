import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, Save, CloudOff, Users } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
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
  bulkMarkAttendance,
  getAttendanceSession,
  getMarkingBoard,
  type AttendanceStatus,
} from "@/lib/attendance.functions";
import { qk } from "@/lib/query-keys";
import { AvailabilityBadge } from "@/components/players/availability-badge";
import { guardRoute } from "@/lib/module-guard";
import {
  enqueueBulkMark,
  getLocalSession,
  isLocalId,
  resolveSessionAlias,
  listCachedPlayers,
  listLocalRecords,
  replacePlayersCache,
} from "@/lib/offline/attendance-outbox";
import { drainOnce } from "@/lib/offline/sync-engine";
import { useSyncStatus } from "@/hooks/use-sync-status";

export const Route = createFileRoute("/_authenticated/attendance/$id/mark")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "attendance.manage" }),
  component: MarkAttendancePage,
});

const STATUSES: AttendanceStatus[] = ["present", "absent", "late", "excused", "injured"];

type Entry = { status: AttendanceStatus; notes: string };

function defaultStatusFor(avail: string | null): AttendanceStatus {
  if (avail === "injured") return "injured";
  return "present";
}

type BoardRow = {
  player_id: string;
  full_name: string;
  jersey_number: number | null;
  primary_position: string | null;
  current_availability: string | null;
  existingStatus: AttendanceStatus | null;
  existingNotes: string | null;
};

function MarkAttendancePage() {
  const { id: routeId } = Route.useParams();
  const id = resolveSessionAlias(routeId);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { online } = useSyncStatus();
  const isLocal = isLocalId(id);

  // Session info: server first, fall back to local cache.
  const sessionQuery = useQuery({
    queryKey: qk.attendance.detail(id),
    queryFn: async () => {
      if (isLocal) {
        const s = await getLocalSession(id);
        if (!s) throw new Error("Local session not found");
        return {
          id: s.id,
          title: s.title,
          session_type: s.session_type,
          session_date: s.session_date,
          notes: s.notes,
          duration_minutes: s.duration_minutes,
        };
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

  // Marking board: server first (fresh players + availability); on failure or
  // if the session is local, fall back to cached players + local records.
  const boardQuery = useQuery({
    queryKey: qk.attendance.marking(id),
    queryFn: async (): Promise<BoardRow[]> => {
      if (!isLocal && online) {
        try {
          const board = await getMarkingBoard({ data: { sessionId: id } });
          // Refresh cache while we have fresh data.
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
          return board.map((r) => ({
            player_id: r.player_id,
            full_name: r.full_name,
            jersey_number: r.jersey_number,
            primary_position: r.primary_position,
            current_availability: r.current_availability,
            existingStatus: r.record?.status ?? null,
            existingNotes: r.record?.notes ?? null,
          }));
        } catch {
          /* fall through to cache */
        }
      }
      // Offline / local session path: cached players + local records overlay.
      const [players, localRecs] = await Promise.all([listCachedPlayers(), listLocalRecords(id)]);
      if (players.length === 0) {
        throw new Error(
          "No cached players available. Open the Attendance page while online at least once to prepare offline mode.",
        );
      }
      const recMap = new Map(localRecs.map((r) => [r.player_id, r]));
      return players.map((p) => {
        const rec = recMap.get(p.id);
        return {
          player_id: p.id,
          full_name: p.full_name,
          jersey_number: p.jersey_number,
          primary_position: p.primary_position,
          current_availability: p.current_availability,
          existingStatus: rec?.status ?? null,
          existingNotes: rec?.notes ?? null,
        };
      });
    },
    networkMode: "always",
    refetchOnMount: "always",
    staleTime: 0,
  });

  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [dirty, setDirty] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Re-seed from the freshest board whenever the saved statuses change and the
  // coach has no unsaved edits, so returning to this screen always shows what
  // is actually stored.
  useEffect(() => {
    if (!boardQuery.data) return;
    const sig = boardQuery.data
      .map((r) => `${r.player_id}:${r.existingStatus ?? ""}:${r.existingNotes ?? ""}`)
      .join("|");
    if (sig === signature) return;
    if (signature !== null && dirty) return;
    const next: Record<string, Entry> = {};
    for (const row of boardQuery.data) {
      next[row.player_id] = {
        status: row.existingStatus ?? defaultStatusFor(row.current_availability),
        notes: row.existingNotes ?? "",
      };
    }
    setEntries(next);
    setSignature(sig);
  }, [boardQuery.data, signature, dirty]);

  async function save() {
    if (!boardQuery.data) return;
    setSaving(true);
    try {
      const entriesArr = boardQuery.data.map((row) => {
        const e = entries[row.player_id];
        return {
          player_id: row.player_id,
          status: e?.status ?? defaultStatusFor(row.current_availability),
          notes: e?.notes?.trim() ? e.notes.trim() : null,
        };
      });

      if (online && !isLocal) {
        // Write straight to the server and wait for confirmation, so a failure
        // is reported instead of silently sitting in the offline queue.
        await bulkMarkAttendance({ data: { sessionId: id, entries: entriesArr } });
      } else {
        await enqueueBulkMark(id, entriesArr);
      }
      setDirty(false);
      qc.invalidateQueries({ queryKey: qk.attendance.all });
      qc.invalidateQueries({ queryKey: qk.attendance.detail(id) });
      qc.invalidateQueries({ queryKey: qk.attendance.marking(id) });
      qc.invalidateQueries({ queryKey: qk.attendance.activeTimer });
      qc.invalidateQueries({ queryKey: qk.attendance.startable });
      qc.invalidateQueries({ queryKey: ["attendance", "local-sessions"] });

      if (online && !isLocal) {
        toast.success(`Saved ${entriesArr.length} record${entriesArr.length === 1 ? "" : "s"}`);
      } else if (online && isLocal) {
        toast.success("Saved locally — syncing session first");
        void drainOnce();
      } else {
        toast.success("Saved offline — will sync when online");
      }
      navigate({ to: "/attendance/$id", params: { id } });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const summary = useMemo(() => {
    const counts: Record<AttendanceStatus, number> = {
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
      injured: 0,
    };
    for (const row of boardQuery.data ?? []) {
      const e = entries[row.player_id];
      const s = e?.status ?? defaultStatusFor(row.current_availability);
      counts[s] += 1;
    }
    return counts;
  }, [boardQuery.data, entries]);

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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Training"
        title={`Mark attendance · ${s.title}`}
        description={`${s.session_date} · ${s.session_type}`}
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/attendance/$id" params={{ id }}>
                <ChevronLeft className="mr-1.5 h-4 w-4" /> Back
              </Link>
            </Button>
            <Button size="sm" onClick={save} disabled={saving}>
              <Save className="mr-1.5 h-4 w-4" />
              {saving ? "Saving…" : online ? "Save attendance" : "Save offline"}
            </Button>
          </div>
        }
      />

      {(!online || isLocal) && (
        <div className="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
          <CloudOff className="h-4 w-4" />
          {!online
            ? "Offline mode — your marks are saved locally and will sync automatically."
            : "This session hasn't synced yet. Marks will sync after the session is created on the server."}
        </div>
      )}

      <div className="flex flex-wrap gap-2 text-sm">
        {STATUSES.map((st) => (
          <span
            key={st}
            className="rounded-md border border-border bg-card px-2 py-1 capitalize text-muted-foreground"
          >
            {st}: <span className="font-semibold text-foreground">{summary[st]}</span>
          </span>
        ))}
        <span className="rounded-md border border-border bg-card px-2 py-1 text-muted-foreground">
          Total: <span className="font-semibold text-foreground">{board.length}</span>
        </span>
      </div>

      {board.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No active players"
          description="Add players to your squad before marking attendance."
        />
      ) : (
        <div className="rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Player</TableHead>
                <TableHead>Position</TableHead>
                <TableHead>Availability</TableHead>
                <TableHead className="w-48">Attendance</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {board.map((row) => {
                const entry = entries[row.player_id] ?? {
                  status: defaultStatusFor(row.current_availability),
                  notes: "",
                };
                return (
                  <TableRow key={row.player_id}>
                    <TableCell>
                      <div className="font-medium">
                        {row.jersey_number != null ? `#${row.jersey_number} ` : ""}
                        {row.full_name}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {row.primary_position ?? "—"}
                    </TableCell>
                    <TableCell>
                      <AvailabilityBadge state={row.current_availability} />
                    </TableCell>
                    <TableCell>
                      <Select
                        value={entry.status}
                        onValueChange={(v) =>
                          setEntries((prev) => ({
                            ...prev,
                            [row.player_id]: {
                              ...(prev[row.player_id] ?? { notes: "" }),
                              status: v as AttendanceStatus,
                            },
                          }))
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUSES.map((st) => (
                            <SelectItem key={st} value={st} className="capitalize">
                              {st}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input
                        placeholder="Optional note"
                        value={entry.notes}
                        onChange={(e) =>
                          setEntries((prev) => ({
                            ...prev,
                            [row.player_id]: {
                              ...(prev[row.player_id] ?? {
                                status: defaultStatusFor(row.current_availability),
                              }),
                              notes: e.target.value,
                            },
                          }))
                        }
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
