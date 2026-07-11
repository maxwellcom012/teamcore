import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Activity, CheckCircle2, Lock, ShieldAlert } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { qk } from "@/lib/query-keys";
import {
  getMySrpeQueue,
  submitSrpe,
  type SrpeSessionQueueItem,
  type SrpeExcludedQueueItem,
} from "@/lib/srpe.functions";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/training-load/submit")({
  component: SubmitRpePage,
});

const RPE_LABELS: Record<number, string> = {
  0: "Rest",
  1: "Very easy",
  2: "Easy",
  3: "Moderate",
  4: "Somewhat hard",
  5: "Hard",
  6: "Hard+",
  7: "Very hard",
  8: "Very hard+",
  9: "Extremely hard",
  10: "Maximal",
};

function SubmitRpePage() {
  const { player, hasPermission } = usePermissions();
  const canManage = hasPermission("srpe.manage");
  const qc = useQueryClient();

  const q = useQuery({
    queryKey: qk.srpe.myQueue,
    queryFn: () => getMySrpeQueue(),
    enabled: !!player,
  });

  const mutation = useMutation({
    mutationFn: (v: { attendance_session_id: string; rpe: number; notes: string | null }) =>
      submitSrpe({ data: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.srpe.all });
      qc.invalidateQueries({ queryKey: qk.analytics.all });
      toast.success("RPE submitted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!player) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Performance" title="Submit RPE" />
        <Card>
          <CardContent className="py-8">
            <EmptyState
              icon={Activity}
              title="Player profile required"
              description="Only linked players can submit their own RPE. Ask a coach to link your profile to a player record."
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  const items = q.data?.items ?? [];
  const excluded = q.data?.excluded ?? [];
  const windowDays = q.data?.submission_days ?? 30;
  const editHours = q.data?.edit_window_hours ?? 48;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Performance"
        title="Submit RPE"
        description={`Rate how hard each session felt (0–10). Submission window: last ${windowDays} days · Edit window: ${editHours}h.`}
      />

      {q.isLoading ? (
        <LoadingRows rows={4} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : items.length === 0 && excluded.length === 0 ? (
        <Card>
          <CardContent className="py-8">
            <EmptyState
              icon={Activity}
              title="No sessions to rate"
              description={`Attended sessions from the last ${windowDays} days will appear here after a coach marks attendance.`}
            />
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {items.map((item) => (
            <SessionRpeCard
              key={item.session_id}
              item={item}
              canManage={canManage}
              onSubmit={(rpe, notes) =>
                mutation.mutateAsync({
                  attendance_session_id: item.session_id,
                  rpe,
                  notes,
                })
              }
              submitting={mutation.isPending}
            />
          ))}

          {excluded.length > 0 && (
            <Card>
              <CardHeader className="flex-row items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-sm">
                  Excluded sessions ({excluded.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <p className="text-xs text-muted-foreground">
                  These sessions are hidden from RPE submission because you were injured,
                  unavailable, or suspended on that date.
                </p>
                <ul className="flex flex-col gap-1.5">
                  {excluded.map((e) => (
                    <li
                      key={e.session_id}
                      className="flex items-center justify-between rounded-md border border-dashed border-border/60 px-3 py-2 text-sm"
                    >
                      <div className="flex flex-col leading-tight">
                        <span className="font-medium">{e.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {e.session_date} · {e.session_type} · {e.detail}
                        </span>
                      </div>
                      <Badge variant="outline" className="capitalize">
                        {e.reason.replace("_", " ")}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function SessionRpeCard({
  item,
  canManage,
  onSubmit,
  submitting,
}: {
  item: SrpeSessionQueueItem;
  canManage: boolean;
  onSubmit: (rpe: number, notes: string | null) => Promise<unknown>;
  submitting: boolean;
}) {
  const [rpe, setRpe] = useState<number | null>(item.rpe);
  const [notes, setNotes] = useState<string>("");

  const editLocked = item.submitted && !item.can_edit && !canManage;
  const noDuration = !item.duration_minutes;
  const disabled = noDuration || editLocked;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="text-sm">{item.title}</CardTitle>
          <p className="text-xs text-muted-foreground">
            {item.session_date} · {item.session_type} ·{" "}
            {item.duration_minutes ? `${item.duration_minutes} min` : "no duration set"}
          </p>
        </div>
        {item.submitted && (
          <Badge className="bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Submitted · RPE {item.rpe} · Load {Math.round(item.session_load ?? 0)}
          </Badge>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {noDuration && (
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
            This session has no duration set. Ask a coach to add duration to the attendance
            session before rating.
          </p>
        )}
        {editLocked && (
          <p className="flex items-center gap-2 rounded-md border border-muted bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5" />
            {item.edit_locked_reason ?? "Editing closed."} Ask a coach to update if needed.
          </p>
        )}

        <div>
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">
            How hard was it? (0–10)
          </Label>
          <div className="mt-2 grid grid-cols-11 gap-1.5">
            {Array.from({ length: 11 }, (_, n) => n).map((n) => (
              <button
                key={n}
                type="button"
                disabled={disabled || submitting}
                onClick={() => setRpe(n)}
                className={`h-10 rounded-md border text-sm font-semibold transition ${
                  rpe === n
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card hover:bg-muted"
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {n}
              </button>
            ))}
          </div>
          {rpe !== null && (
            <p className="mt-1 text-xs text-muted-foreground">
              {rpe} · {RPE_LABELS[rpe]}
              {item.duration_minutes ? (
                <>
                  {" · "}Load ≈ <span className="font-mono">{rpe * item.duration_minutes}</span>
                </>
              ) : null}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`notes-${item.session_id}`}>Notes (optional)</Label>
          <Textarea
            id={`notes-${item.session_id}`}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={disabled || submitting}
          />
        </div>

        <div className="flex justify-end">
          <Button
            disabled={disabled || submitting || rpe === null}
            onClick={async () => {
              if (rpe === null) return;
              await onSubmit(rpe, notes.trim() || null);
            }}
          >
            {item.submitted ? "Update RPE" : "Submit RPE"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
