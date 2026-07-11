import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, XCircle, RotateCcw, Check, Circle, PlayCircle } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  cancelAssignment,
  getAssignment,
  markProgress,
  reopenAssignment,
  type CorrectiveProgressStatus,
} from "@/lib/corrective.functions";

export const Route = createFileRoute("/_authenticated/corrective-programs/assignments/$id")({
  component: AssignmentDetailPage,
});

function AssignmentDetailPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("corrective.manage");

  const q = useQuery({
    queryKey: qk.corrective.assignment(id),
    queryFn: () => getAssignment({ data: { id } }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: qk.corrective.all });
    qc.invalidateQueries({ queryKey: qk.corrective.assignment(id) });
    if (q.data) {
      qc.invalidateQueries({ queryKey: qk.corrective.playerAnalytics(q.data.player_id) });
      qc.invalidateQueries({ queryKey: qk.corrective.rtpReadiness(q.data.player_id) });
    }
  };

  const cancel = useMutation({
    mutationFn: () => cancelAssignment({ data: { id } }),
    onSuccess: () => { invalidate(); toast.success("Assignment cancelled"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const reopen = useMutation({
    mutationFn: () => reopenAssignment({ data: { id } }),
    onSuccess: () => { invalidate(); toast.success("Assignment reopened"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const mark = useMutation({
    mutationFn: (v: { progress_id: string; status: CorrectiveProgressStatus }) =>
      markProgress({ data: v }),
    onSuccess: () => invalidate(),
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading) return <LoadingRows rows={6} />;
  if (q.error) return <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />;
  if (!q.data) return null;
  const a = q.data;

  const groups = new Map<string, typeof a.progress>();
  for (const p of a.progress) {
    const key = `W${p.week}·D${p.day}`;
    const g = groups.get(key) ?? [];
    g.push(p);
    groups.set(key, g);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title={a.program_name}
        description={`${a.player_name} · ${a.start_date} → ${a.end_date ?? "—"}`}
        actions={
          <div className="flex gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/corrective-programs/assignments"><ChevronLeft className="mr-1.5 h-4 w-4" /> All</Link>
            </Button>
            {canManage && a.status === "completed" && (
              <Button variant="outline" size="sm" onClick={() => reopen.mutate()}>
                <RotateCcw className="mr-1.5 h-4 w-4" /> Reopen
              </Button>
            )}
            {canManage && a.status !== "cancelled" && a.status !== "completed" && (
              <Button variant="outline" size="sm" onClick={() => cancel.mutate()}>
                <XCircle className="mr-1.5 h-4 w-4" /> Cancel
              </Button>
            )}
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-sm">Overview</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Status" value={<Badge variant="outline" className="capitalize">{a.status.replace("_"," ")}</Badge>} />
            <Row label="Completion" value={`${a.completion_pct.toFixed(0)}%`} />
            <Row label="Start" value={a.start_date} />
            <Row label="End" value={a.end_date ?? "—"} />
            {a.is_overdue && (
              <Badge className="bg-destructive text-destructive-foreground">overdue</Badge>
            )}
            {a.notes && <div className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{a.notes}</div>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Linked injury</CardTitle></CardHeader>
          <CardContent className="text-sm">
            {a.linked_injury ? (
              <div className="space-y-1">
                <Link to="/injuries/$id" params={{ id: a.linked_injury.id }} className="font-medium hover:underline">
                  {a.linked_injury.injury_type}
                </Link>
                <div className="text-xs text-muted-foreground">
                  {a.linked_injury.body_area ?? "—"} · <span className="capitalize">{a.linked_injury.severity.replace("_"," ")}</span> · <span className="capitalize">{a.linked_injury.status}</span>
                </div>
                {a.linked_injury.expected_return_date && (
                  <div className="text-xs">Expected return: {a.linked_injury.expected_return_date}</div>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No injury linked.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-sm">Player</CardTitle></CardHeader>
          <CardContent>
            <Link to="/players/$id" params={{ id: a.player_id }} className="text-sm hover:underline">
              {a.jersey_number != null ? `#${a.jersey_number} ` : ""}{a.player_name}
            </Link>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Progress</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {Array.from(groups.entries()).map(([key, list]) => (
            <div key={key} className="rounded-md border border-border/60 p-2">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{key}</div>
              <ul className="flex flex-col gap-1">
                {list.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 rounded border border-border/40 px-2 py-1.5 text-sm">
                    <div>
                      <div className="font-medium">{p.exercise_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {[
                          p.sets ? `${p.sets}×` : null,
                          p.reps ? `${p.reps} reps` : null,
                          p.duration_seconds ? `${p.duration_seconds}s` : null,
                        ].filter(Boolean).join(" · ")}
                        {p.completed_at ? ` · completed ${p.completed_at.slice(0, 10)}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <StatusButton
                        active={p.status === "pending"}
                        onClick={() => mark.mutate({ progress_id: p.id, status: "pending" })}
                        icon={Circle}
                      />
                      <StatusButton
                        active={p.status === "in_progress"}
                        onClick={() => mark.mutate({ progress_id: p.id, status: "in_progress" })}
                        icon={PlayCircle}
                      />
                      <StatusButton
                        active={p.status === "completed"}
                        onClick={() => mark.mutate({ progress_id: p.id, status: "completed" })}
                        icon={Check}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className="text-sm">{value}</span>
    </div>
  );
}

function StatusButton({
  active,
  onClick,
  icon: Icon,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-7 w-7 items-center justify-center rounded-md transition ${
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-accent"
      }`}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}
