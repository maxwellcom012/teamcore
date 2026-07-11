import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, Save } from "lucide-react";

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
import { Users } from "lucide-react";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/attendance/$id/mark")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "attendance.manage" }),
  component: MarkAttendancePage,
});

const STATUSES: AttendanceStatus[] = ["present", "absent", "late", "excused", "injured"];

type Entry = {
  status: AttendanceStatus;
  notes: string;
};

function defaultStatusFor(avail: string | null): AttendanceStatus {
  if (avail === "injured") return "injured";
  return "present";
}

function MarkAttendancePage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: qk.attendance.detail(id),
    queryFn: () => getAttendanceSession({ data: { id } }),
  });
  const boardQuery = useQuery({
    queryKey: qk.attendance.marking(id),
    queryFn: () => getMarkingBoard({ data: { sessionId: id } }),
  });

  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [initialised, setInitialised] = useState(false);

  useEffect(() => {
    if (!boardQuery.data || initialised) return;
    const next: Record<string, Entry> = {};
    for (const row of boardQuery.data) {
      const rec = row.record;
      next[row.player_id] = {
        status: rec?.status ?? defaultStatusFor(row.current_availability),
        notes: rec?.notes ?? "",
      };
    }
    setEntries(next);
    setInitialised(true);
  }, [boardQuery.data, initialised]);

  const save = useMutation({
    mutationFn: () =>
      bulkMarkAttendance({
        data: {
          sessionId: id,
          entries: (boardQuery.data ?? []).map((row) => {
            const e = entries[row.player_id];
            return {
              player_id: row.player_id,
              status: e?.status ?? defaultStatusFor(row.current_availability),
              notes: e?.notes?.trim() ? e.notes.trim() : null,
            };
          }),
        },
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: qk.attendance.all });

      qc.invalidateQueries({ queryKey: qk.srpe.all });
      qc.invalidateQueries({ queryKey: qk.attendance.detail(id) });
      qc.invalidateQueries({ queryKey: qk.attendance.marking(id) });
      qc.invalidateQueries({ queryKey: qk.players.all });
      qc.invalidateQueries({ queryKey: qk.analytics.all });
      toast.success(`Saved ${res.count} record${res.count === 1 ? "" : "s"}`);
      navigate({ to: "/attendance/$id", params: { id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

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
            <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
              <Save className="mr-1.5 h-4 w-4" />
              {save.isPending ? "Saving…" : "Save attendance"}
            </Button>
          </div>
        }
      />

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
                const entry =
                  entries[row.player_id] ?? {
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
