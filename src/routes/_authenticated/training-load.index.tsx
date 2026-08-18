import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Send, CheckCircle2, HeartPulse, ArrowRight, BellRing } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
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
import {
  getTeamLoadDashboard,
  getMySrpeQueue,
  getDailySrpeBoard,
  reopenSessionSrpe,
  type LoadVariant,
} from "@/lib/srpe.functions";
import {
  RELIABILITY_LABEL,
  compliancePct,
  reliabilityBadgeClass,
  type LoadReliability,
} from "@/lib/load-reliability.shared";
import { toast } from "sonner";
import { usePermissions } from "@/hooks/use-permissions";
import { LoadAnalyticsCard } from "@/components/analytics/load-analytics-card";
import { PlayerLoadGuideButton } from "@/components/analytics/player-load-guide";

export const Route = createFileRoute("/_authenticated/training-load/")({
  component: TrainingLoadIndex,
});

const VARIANTS: Array<{ key: LoadVariant; label: string }> = [
  { key: "combined", label: "Combined" },
  { key: "training", label: "Training" },
  { key: "match", label: "Match" },
];

const EMPTY_QUALITY = {
  expectedDays: 0,
  answeredDays: 0,
  compliance: 0,
  spanDays: 0,
  weeksCovered: 0,
};

/** Defensive readers — cached/older payloads may not carry quality metadata. */
function rowQuality(r: { data_quality?: typeof EMPTY_QUALITY }) {
  return r.data_quality ?? EMPTY_QUALITY;
}
function rowReliability(r: { reliability?: LoadReliability }): LoadReliability {
  return r.reliability ?? "insufficient";
}

function TrainingLoadIndex() {
  const { hasAnyPermission, hasPermission, isModuleActive, player } = usePermissions();
  // Only managers/coaches see the team dashboard. Players — even if their role
  // technically has srpe.view — always see their own personal load view.
  const canViewTeam = hasAnyPermission(["srpe.manage", "load.manage"]);
  const canPlayerState =
    isModuleActive("player_state") &&
    (hasPermission("player_state.view") || hasPermission("player_state.manage"));
  const isPlayerView = !!player && !canViewTeam;

  if (isPlayerView) {
    return <PlayerTrainingLoadView playerId={player.id} />;
  }

  return (
    <TeamTrainingLoadView
      player={player}
      canViewTeam={canViewTeam}
      canPlayerState={canPlayerState}
    />
  );
}

function TeamTrainingLoadView({
  player,
  canViewTeam,
  canPlayerState,
}: {
  player: { id: string } | null;
  canViewTeam: boolean;
  canPlayerState: boolean;
}) {
  const [variant, setVariant] = useState<LoadVariant>("combined");
  const [onlyReliable, setOnlyReliable] = useState(false);

  const q = useQuery({
    queryKey: qk.srpe.teamDashboard(),
    queryFn: () => getTeamLoadDashboard(),
    enabled: canViewTeam,
  });

  const view = q.data ? q.data[variant] : null;
  const allRows = view?.rows ?? [];
  const readyCount = allRows.filter((r) => r.reliability === "ready").length;
  const filteredRows = onlyReliable
    ? allRows.filter((r) => r.reliability === "ready")
    : allRows;
  const sort = useTableSort<
    "player_name" | "reliability" | "answered" | "weekly_load" | "acute_7d" | "chronic_28d"
  >("player_name", "asc");
  const RELIABILITY_RANK: Record<string, number> = { ready: 0, limited: 1, insufficient: 2 };
  const rows = sort.apply(filteredRows, {
    player_name: (r) => r.player_name,
    reliability: (r) => RELIABILITY_RANK[rowReliability(r)] ?? 99,
    answered: (r) => {
      const qd = rowQuality(r);
      return qd.expectedDays > 0 ? qd.answeredDays / qd.expectedDays : -1;
    },
    weekly_load: (r) => r.weekly_load,
    acute_7d: (r) => r.acute_7d,
    chronic_28d: (r) => r.chronic_28d,
  });
  const avg = (pick: (r: (typeof allRows)[number]) => number) =>
    rows.length === 0 ? 0 : Math.round(rows.reduce((s, r) => s + pick(r), 0) / rows.length);


  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Performance"
        title="Training Load"
        description="Session Load, ACWR, Monotony & Strain — computed from Attendance × RPE."
        actions={
          player ? (
            <Button asChild size="sm">
              <Link to="/training-load/submit">
                <Send className="mr-1.5 h-4 w-4" /> Submit my RPE
              </Link>
            </Button>
          ) : undefined
        }
      />

      {!canViewTeam ? (
        <Card>
          <CardContent className="py-8">
            <EmptyState
              icon={Activity}
              title="Team dashboard restricted"
              description="You don't have permission to view the team training-load dashboard. Submit your own RPE using the button above."
            />
          </CardContent>
        </Card>
      ) : q.isLoading ? (
        <LoadingRows rows={6} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : !view ? null : (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="flex rounded-md border border-border p-0.5">
              {VARIANTS.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => setVariant(v.key)}
                  className={`rounded-sm px-3 py-1.5 text-xs font-medium transition ${
                    variant === v.key
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">
              Filter switches instantly — data preloaded in one request.
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2.5">
            <div className="text-xs text-muted-foreground">
              Data reliability · {readyCount} of {allRows.length} players have at least 3 weeks of
              history with 80%+ answered sessions.
            </div>
            <div className="flex rounded-md border border-border p-0.5">
              <button
                type="button"
                onClick={() => setOnlyReliable(false)}
                className={`rounded-sm px-3 py-1.5 text-xs font-medium transition ${
                  !onlyReliable
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                All players
              </button>
              <button
                type="button"
                onClick={() => setOnlyReliable(true)}
                className={`rounded-sm px-3 py-1.5 text-xs font-medium transition ${
                  onlyReliable
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Reliable only ({readyCount})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <KPI
              label={`Team avg acute (7d) · ${variant}`}
              value={avg((r) => r.acute_7d).toLocaleString()}
            />
            <KPI
              label={`Team avg chronic (28d) · ${variant}`}
              value={avg((r) => r.chronic_28d).toLocaleString()}
            />
            <KPI
              label="Weekly team load"
              value={rows.reduce((s, r) => s + (r.weekly_load || 0), 0).toLocaleString()}
            />
          </div>


          {canPlayerState ? (
            <Link
              to="/player-state"
              className="group flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/40 px-4 py-3 transition hover:bg-muted/70"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-md bg-primary/10 p-2 text-primary">
                  <HeartPulse className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-medium">Risk analysis lives in Player State</div>
                  <div className="text-xs text-muted-foreground">
                    ACWR, Monotony, Strain and readiness-adjusted load — combined with Wellness.
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 text-xs font-medium text-primary">
                Open Player State
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </div>
            </Link>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Player load ({variant})</CardTitle>
            </CardHeader>
            <CardContent>
              {rows.length === 0 || rows.every((r) => r.acute_7d === 0 && r.chronic_28d === 0) ? (
                <EmptyState
                  icon={Activity}
                  title={
                    onlyReliable
                      ? "No players with reliable data yet"
                      : `No ${variant === "combined" ? "" : variant + " "}sRPE data yet`
                  }
                  description={
                    onlyReliable
                      ? "A player needs 3 weeks of history and 80%+ answered sessions to be reliable. Switch to All players to see everyone."
                      : "Players will appear here once attendance is marked and RPE is submitted."
                  }
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <SortableHead sort={sort} field="player_name">Player</SortableHead>
                      <SortableHead sort={sort} field="reliability">Data</SortableHead>
                      <SortableHead sort={sort} field="answered" align="right">Answered</SortableHead>
                      <SortableHead sort={sort} field="weekly_load" align="right">Weekly</SortableHead>
                      <SortableHead sort={sort} field="acute_7d" align="right">Acute (7d)</SortableHead>
                      <SortableHead sort={sort} field="chronic_28d" align="right">Chronic (28d)</SortableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.player_id}>
                        <TableCell>
                          <Link
                            to="/players/$id"
                            params={{ id: r.player_id }}
                            className="hover:underline"
                          >
                            {r.jersey_number != null ? `#${r.jersey_number} ` : ""}
                            {r.player_name}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <Badge className={reliabilityBadgeClass(rowReliability(r))}>
                            {RELIABILITY_LABEL[rowReliability(r)]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {rowQuality(r).answeredDays}/{rowQuality(r).expectedDays} ·{" "}
                          {compliancePct(rowQuality(r))}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {r.weekly_load.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {r.acute_7d.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {r.chronic_28d.toLocaleString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>

                </Table>
              )}
            </CardContent>
          </Card>

          <DailyResponsesCard />
        </>
      )}
    </div>
  );
}

/**
 * Staff answer sheet for a single day: every player expected to submit sRPE
 * (present/late in that day's sessions) with their answer or a pending flag.
 */
function DailyResponsesCard() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const { hasAnyPermission } = usePermissions();
  const canManage = hasAnyPermission(["srpe.manage", "load.manage"]);
  const queryClient = useQueryClient();
  const reopen = useMutation({
    mutationFn: (vars: { sessionId: string; hours: number }) =>
      reopenSessionSrpe({ data: { session_id: vars.sessionId, hours: vars.hours } }),
    onSuccess: (res) => {
      toast.success(
        `Survey reopened — notified ${res.notified} of ${res.pending} pending player(s)` +
          (res.without_push > 0 ? ` · ${res.without_push} have no push enabled` : ""),
      );
      void queryClient.invalidateQueries({ queryKey: ["srpe-daily-board"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });
  const q = useQuery({
    queryKey: ["srpe-daily-board", date],
    queryFn: () => getDailySrpeBoard({ data: { date } }),
  });
  const board = q.data;
  const sort = useTableSort<
    "player_name" | "session" | "rpe" | "duration_minutes" | "session_load" | "submitted_at" | "submitted"
  >("player_name", "asc");
  const boardRows = sort.apply(board?.rows ?? [], {
    player_name: (r) => r.player_name,
    session: (r) => board?.sessions.find((s) => s.id === r.session_id)?.title ?? null,
    rpe: (r) => r.rpe,
    duration_minutes: (r) => r.duration_minutes,
    session_load: (r) => r.session_load,
    submitted_at: (r) => r.submitted_at,
    submitted: (r) => r.submitted,
  });

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-sm">Daily responses</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Who answered the sRPE survey on a given day — and exactly what they reported.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={date}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="w-40"
            aria-label="Response date"
          />
          {board && board.expected > 0 && (
            <Badge
              variant={board.answered === board.expected ? "default" : "secondary"}
              className="tabular-nums whitespace-nowrap"
            >
              {board.answered}/{board.expected} answered
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <LoadingRows rows={3} />
        ) : q.error ? (
          <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
        ) : !board || board.sessions.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No sessions on this date"
            description="Pick another day to review its sRPE responses."
          />
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {board.sessions.map((s) => {
                const pending = board.rows.filter(
                  (r) => r.session_id === s.id && !r.submitted,
                ).length;
                return (
                  <div key={s.id} className="flex items-center gap-1.5">
                    <Badge variant="outline" className="capitalize">
                      {s.title} · {s.session_type}
                      {s.duration_minutes ? ` · ${s.duration_minutes} min` : ""}
                    </Badge>
                    {canManage && pending > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 gap-1 text-xs"
                        disabled={reopen.isPending}
                        onClick={() => reopen.mutate({ sessionId: s.id, hours: 24 })}
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        Reopen &amp; notify ({pending})
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
            {board.rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No players were marked present or late in these sessions.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <SortableHead sort={sort} field="player_name">Player</SortableHead>
                      <SortableHead sort={sort} field="session">Session</SortableHead>
                      <SortableHead sort={sort} field="rpe" align="right">RPE</SortableHead>
                      <SortableHead sort={sort} field="duration_minutes" align="right">Min</SortableHead>
                      <SortableHead sort={sort} field="session_load" align="right">Load (AU)</SortableHead>
                      <SortableHead sort={sort} field="submitted_at">Submitted</SortableHead>
                      <SortableHead sort={sort} field="submitted">Status</SortableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {boardRows.map((r) => {
                      const session = board.sessions.find((s) => s.id === r.session_id);
                      return (
                        <TableRow key={`${r.session_id}:${r.player_id}`}>
                          <TableCell>
                            <Link
                              to="/players/$id"
                              params={{ id: r.player_id }}
                              className="hover:underline"
                            >
                              {r.jersey_number != null ? `#${r.jersey_number} ` : ""}
                              {r.player_name}
                            </Link>
                            {r.notes && (
                              <div
                                className="max-w-48 truncate text-xs text-muted-foreground"
                                title={r.notes}
                              >
                                {r.notes}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {session?.title ?? "—"}
                          </TableCell>
                          <TableCell className="text-right font-mono">{r.rpe ?? "—"}</TableCell>
                          <TableCell className="text-right font-mono">
                            {r.duration_minutes ?? "—"}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {r.session_load != null ? Math.round(r.session_load) : "—"}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {r.submitted_at
                              ? new Date(r.submitted_at).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "—"}
                          </TableCell>
                          <TableCell>
                            {r.submitted ? (
                              <Badge className="border border-emerald-500/30 bg-emerald-500/15 text-emerald-600">
                                <CheckCircle2 className="mr-1 h-3 w-3" />
                                Answered
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="border-amber-500/40 text-amber-600"
                              >
                                Pending
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function KPI({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | number;
  tone?: "red" | "amber";
}) {
  const toneCls =
    tone === "red" ? "text-destructive" : tone === "amber" ? "text-amber-600" : "text-foreground";
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${toneCls}`}>{value}</div>
    </div>
  );
}

function PlayerTrainingLoadView({ playerId }: { playerId: string }) {
  const q = useQuery({
    queryKey: qk.srpe.myQueue,
    queryFn: () => getMySrpeQueue(),
  });
  const items = q.data?.items ?? [];
  const excluded = q.data?.excluded ?? [];
  const hasPending = items.some((it) => !it.submitted);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Performance"
        title="My training load"
        description="Rate today's sessions and track your load over time."
        actions={
          <div className="flex items-center gap-2">
            <PlayerLoadGuideButton />
            {items.length > 0 ? (
              <Button asChild size="sm">
                <Link to="/training-load/submit">
                  <Send className="mr-1.5 h-4 w-4" />
                  {hasPending ? "Submit RPE" : "Review RPE"}
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Today&rsquo;s sessions</CardTitle>
        </CardHeader>
        <CardContent>
          {q.isLoading ? (
            <LoadingRows rows={2} />
          ) : q.error ? (
            <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
          ) : items.length === 0 && excluded.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No session today"
              description="Enjoy your rest — sRPE opens on training or match days after your session ends."
            />
          ) : items.length === 0 ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">
                No session is open for rating right now.
              </p>
              <ul className="flex flex-col gap-1.5">
                {excluded.map((e) => (
                  <li
                    key={e.session_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-border/60 px-3 py-2 text-sm"
                  >
                    <div className="flex flex-col leading-tight">
                      <span className="font-medium">{e.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {e.session_date} · {e.session_type} · {e.detail}
                      </span>
                    </div>
                    <Badge variant="outline" className="capitalize">
                      {e.reason.replace(/_/g, " ")}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>

          ) : (
            <ul className="flex flex-col gap-2">
              {items.map((it) => (
                <li
                  key={it.session_id}
                  className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2 text-sm"
                >
                  <div className="flex flex-col leading-tight">
                    <span className="font-medium">{it.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {it.session_date} · {it.session_type} ·{" "}
                      {it.duration_minutes ? `${it.duration_minutes} min` : "no duration"}
                    </span>
                  </div>
                  {it.submitted ? (
                    <Badge className="bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                      <CheckCircle2 className="mr-1 h-3 w-3" />
                      RPE {it.rpe}
                    </Badge>
                  ) : (
                    <Badge variant="outline">Pending</Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <LoadAnalyticsCard playerId={playerId} />
    </div>
  );
}
