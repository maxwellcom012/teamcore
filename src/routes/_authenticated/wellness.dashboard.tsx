import { Fragment, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, ChevronDown, ChevronRight, FileDown, HeartPulse, Users } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SortableHead, useTableSort } from "@/components/common/sortable-table";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  clearWellnessOverrides,
  closeWellnessForPlayers,
  getPlayerWellnessHistory,
  getTeamWellnessDashboard,
  getWellnessOverrides,
  getWellnessWindow,
  reopenWellnessForPlayers,
} from "@/lib/wellness.functions";
import {
  BandBadge,
  RiskBadge,
  ScoreBadge,
  TrendBadge,
  scoreBand,
} from "@/components/wellness/score-badge";
import { AnswerBreakdown } from "@/components/wellness/answer-breakdown";
import { EditWellnessSubmissionDialog } from "@/components/wellness/edit-submission-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { WellnessReportDialog } from "@/components/wellness/wellness-report-dialog";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/wellness/dashboard")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "wellness",
      permission: ["wellness.view", "wellness.manage"],
    }),
  component: WellnessDashboardPage,
});

function WellnessDashboardPage() {
  const { me, hasAnyPermission, hasPermission } = usePermissions();
  const canView = hasAnyPermission(["wellness.view", "wellness.manage"]);
  const canManage = hasPermission("wellness.manage");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [drawerPlayer, setDrawerPlayer] = useState<{ id: string; name: string } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{
    submissionId: string;
    name: string;
    answers: Array<{ question_id: string; question_key: string; value: number }>;
  } | null>(null);
  const qc = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.wellness.dashboard(date),
    queryFn: () => getTeamWellnessDashboard({ data: { date } }),
    enabled: !!me && canView,
  });

  const windowQ = useQuery({
    queryKey: qk.wellness.window,
    queryFn: () => getWellnessWindow(),
    enabled: !!me && canView,
  });

  const overridesQ = useQuery({
    queryKey: qk.wellness.overrides(date),
    queryFn: () => getWellnessOverrides({ data: { date } }),
    enabled: !!me && canManage,
  });
  const overrideOf = (playerId: string) =>
    (overridesQ.data ?? []).find((o) => o.player_id === playerId)?.mode ?? null;

  const sort = useTableSort<
    "jersey_number" | "full_name" | "primary_position" | "submitted" | "score" | "band" | "trend"
  >("full_name", "asc");
  const bandRank: Record<string, number> = { green: 0, amber: 1, red: 2 };
  const trendRank: Record<string, number> = { up: 0, flat: 1, down: 2 };
  const sortedRows = sort.apply(data?.rows ?? [], {
    jersey_number: (r) => r.jersey_number,
    full_name: (r) => r.full_name,
    primary_position: (r) => r.primary_position,
    submitted: (r) => r.submitted,
    score: (r) => r.score,
    band: (r) => (r.band == null ? null : (bandRank[String(r.band)] ?? 99)),
    trend: (r) => (r.trend == null ? null : (trendRank[String(r.trend)] ?? 99)),
  });

  const afterAction = () => {
    setSelected(new Set());
    qc.invalidateQueries({ queryKey: qk.wellness.all });
  };
  const reopen = useMutation({
    mutationFn: (ids: string[]) => reopenWellnessForPlayers({ data: { player_ids: ids, date } }),
    onSuccess: (r) => {
      toast.success(
        `Survey reopened for ${r.reopened} player(s)${r.cleared_submissions ? ` · ${r.cleared_submissions} previous answer set(s) cleared` : ""}`,
      );
      afterAction();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const close = useMutation({
    mutationFn: (ids: string[]) => closeWellnessForPlayers({ data: { player_ids: ids, date } }),
    onSuccess: (r) => {
      toast.success(`Survey closed for ${r.closed} player(s)`);
      afterAction();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const clearOv = useMutation({
    mutationFn: (ids: string[]) => clearWellnessOverrides({ data: { player_ids: ids, date } }),
    onSuccess: () => {
      toast.success("Overrides cleared — normal window applies");
      afterAction();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const busy = reopen.isPending || close.isPending || clearOv.isPending;

  const toggleSelected = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Performance" title="Team wellness" />
        <EmptyState
          icon={HeartPulse}
          title="Not available"
          description="You need wellness.view to see the team dashboard."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Performance"
        title="Team wellness"
        description={
          windowQ.data
            ? `Daily team overview • Submission window ${windowQ.data.start_time}–${windowQ.data.end_time} (${windowQ.data.timezone})`
            : "Daily team overview, red flags, and missing submissions."
        }
        actions={
          <>
            <Button size="sm" variant="outline" onClick={() => setReportOpen(true)}>
              <FileDown className="mr-1 h-4 w-4" />
              Report
            </Button>
            {canManage ? (
              <Button asChild size="sm" variant="outline">
                <Link to="/wellness/questions">Questions</Link>
              </Button>
            ) : null}
          </>
        }
      />
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="date" className="text-xs">
            Date
          </Label>
          <Input
            id="date"
            type="date"
            className="w-40"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {selected.size} selected
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={selected.size === 0 || busy}
              onClick={() => reopen.mutate([...selected])}
            >
              Reopen survey
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={selected.size === 0 || busy}
              onClick={() => close.mutate([...selected])}
            >
              Close survey
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={selected.size === 0 || busy}
              onClick={() => clearOv.mutate([...selected])}
            >
              Clear override
            </Button>
          </div>
        )}
      </div>
      {canManage && (
        <p className="text-xs text-muted-foreground">
          Reopening deletes that player's answers for the selected date and lets them answer again
          even after the daily window closes. Closing blocks them from submitting that day.
        </p>
      )}

      {isLoading ? (
        <LoadingRows rows={6} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : !data ? null : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Metric label="Players" value={data.totals.players} />
            <Metric label="Submitted" value={data.totals.submitted} />
            <Metric label="Missing" value={data.totals.missing} tone="warn" />
            <Metric label="Avg score" value={data.totals.avg_score ?? "—"} />
            <Metric label="Green" value={data.totals.green} tone="ok" />
            <Metric label="Amber" value={data.totals.amber} tone="warn" />
            <Metric label="Red" value={data.totals.red} tone="danger" />
          </div>

          {data.totals.red > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4" />
              {data.totals.red} player{data.totals.red === 1 ? "" : "s"} in the red band today.
            </div>
          )}

          {data.rows.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No players"
              description="Add active players to see wellness data."
            />
          ) : (
            <div className="rounded-lg border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    {canManage && <TableHead className="w-8"></TableHead>}
                    <TableHead className="w-8"></TableHead>
                    <SortableHead sort={sort} field="jersey_number">#</SortableHead>
                    <SortableHead sort={sort} field="full_name">Player</SortableHead>
                    <SortableHead sort={sort} field="primary_position">Position</SortableHead>
                    <SortableHead sort={sort} field="submitted">Status</SortableHead>
                    <SortableHead sort={sort} field="score">Score</SortableHead>
                    <SortableHead sort={sort} field="band">Risk</SortableHead>
                    <SortableHead sort={sort} field="trend">Trend</SortableHead>
                    <TableHead className="text-right"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedRows.map((r) => {
                    const isOpen = expanded.has(r.player_id);
                    return (
                      <Fragment key={r.player_id}>
                        <TableRow className="cursor-pointer" onClick={() => toggle(r.player_id)}>
                          {canManage && (
                            <TableCell onClick={(e) => e.stopPropagation()}>
                              <Checkbox
                                checked={selected.has(r.player_id)}
                                onCheckedChange={() => toggleSelected(r.player_id)}
                                aria-label={`Select ${r.full_name}`}
                              />
                            </TableCell>
                          )}
                          <TableCell>
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-muted-foreground" />
                            )}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {r.jersey_number ?? "—"}
                          </TableCell>
                          <TableCell className="font-medium">{r.full_name}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {r.primary_position ?? "—"}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {r.submitted ? (
                                <span className="text-emerald-600 text-sm">Submitted</span>
                              ) : (
                                <span className="text-amber-600 text-sm">Missing</span>
                              )}
                              {overrideOf(r.player_id) === "open" && (
                                <Badge variant="outline" className="text-xs">
                                  Reopened
                                </Badge>
                              )}
                              {overrideOf(r.player_id) === "closed" && (
                                <Badge variant="outline" className="text-xs">
                                  Closed
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <ScoreBadge score={r.score} thresholds={data.thresholds} />
                          </TableCell>
                          <TableCell>
                            <RiskBadge band={r.band} />
                          </TableCell>
                          <TableCell>
                            <TrendBadge trend={r.trend} />
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              {canManage && r.submitted && r.submission_id && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditing({
                                      submissionId: r.submission_id!,
                                      name: r.full_name,
                                      answers: r.answers.map((a) => ({
                                        question_id: a.question_id,
                                        question_key: a.question_key,
                                        value: a.value,
                                      })),
                                    });
                                  }}
                                >
                                  Edit answers
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDrawerPlayer({ id: r.player_id, name: r.full_name });
                                }}
                              >
                                History
                              </Button>
                              <Link
                                to="/players/$id"
                                params={{ id: r.player_id }}
                                onClick={(e) => e.stopPropagation()}
                                className="text-sm text-primary hover:underline"
                              >
                                Open
                              </Link>
                            </div>
                          </TableCell>
                        </TableRow>
                        {isOpen && (
                          <TableRow>
                            <TableCell colSpan={canManage ? 10 : 9} className="bg-muted/30">
                              <div className="flex flex-col gap-3 py-2">
                                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                                  <InsightMetric label="7-day avg" value={r.avg7 ?? "—"} />
                                  <InsightMetric label="Prev 7-day avg" value={r.prev7 ?? "—"} />
                                  <InsightMetric label="Band" value={<BandBadge band={r.band} />} />
                                  <InsightMetric label="Risk" value={<RiskBadge band={r.band} />} />
                                </div>
                                {r.submitted ? (
                                  <div>
                                    <div className="mb-1 text-xs font-medium text-muted-foreground">
                                      Answer breakdown
                                    </div>
                                    <AnswerBreakdown answers={r.answers} />
                                  </div>
                                ) : (
                                  <p className="text-xs text-muted-foreground">
                                    No submission today. Trend based on last 14 days of data.
                                  </p>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}

      <Sheet open={!!drawerPlayer} onOpenChange={(o) => !o && setDrawerPlayer(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {drawerPlayer && <PlayerHistoryDrawer id={drawerPlayer.id} name={drawerPlayer.name} />}
        </SheetContent>
      </Sheet>

      <EditWellnessSubmissionDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        submissionId={editing?.submissionId ?? null}
        playerName={editing?.name ?? ""}
        date={date}
        answers={editing?.answers ?? []}
      />

      <WellnessReportDialog open={reportOpen} onOpenChange={setReportOpen} />
    </div>
  );
}

function PlayerHistoryDrawer({ id, name }: { id: string; name: string }) {
  const q = useQuery({
    queryKey: qk.wellness.forPlayer(id),
    queryFn: () => getPlayerWellnessHistory({ data: { playerId: id, limit: 60 } }),
  });
  return (
    <div className="flex flex-col gap-4">
      <SheetHeader>
        <SheetTitle>{name}</SheetTitle>
        <SheetDescription>Recent wellness submissions</SheetDescription>
      </SheetHeader>
      {q.isLoading ? (
        <LoadingRows rows={4} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : (q.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">No submissions yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {(q.data ?? []).map((r) => (
            <li key={r.id} className="rounded-md border border-border/60 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium">{r.submission_date}</span>
                <div className="flex items-center gap-2">
                  <ScoreBadge score={r.score} />
                  <BandBadge band={scoreBand(r.score)} />
                </div>
              </div>
              <AnswerBreakdown answers={r.answers} />
              {r.notes && <p className="mt-2 text-xs text-muted-foreground">{r.notes}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone?: "ok" | "warn" | "danger";
}) {
  const cls =
    tone === "ok"
      ? "text-emerald-600"
      : tone === "warn"
        ? "text-amber-600"
        : tone === "danger"
          ? "text-red-600"
          : "text-foreground";
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`mt-1 text-xl font-semibold ${cls}`}>{value}</div>
    </div>
  );
}

function InsightMetric({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-md border border-border/60 bg-card px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-sm font-medium">{value}</div>
    </div>
  );
}
