import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, Send, CheckCircle2, HeartPulse, ArrowRight } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { qk } from "@/lib/query-keys";
import { getTeamLoadDashboard, getMySrpeQueue, type LoadVariant } from "@/lib/srpe.functions";
import { usePermissions } from "@/hooks/use-permissions";
import { LoadAnalyticsCard } from "@/components/analytics/load-analytics-card";
import { PlayerLoadGuideButton } from "@/components/analytics/player-load-guide";

export const Route = createFileRoute("/_authenticated/training-load/")({
  component: TrainingLoadIndex,
});

function riskBadge(risk: "low" | "moderate" | "high") {
  const cls =
    risk === "high"
      ? "bg-destructive text-destructive-foreground"
      : risk === "moderate"
        ? "bg-amber-500/15 text-amber-600 border border-amber-500/30"
        : "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30";
  return <Badge className={cls}>{risk}</Badge>;
}

const VARIANTS: Array<{ key: LoadVariant; label: string }> = [
  { key: "combined", label: "Combined" },
  { key: "training", label: "Training" },
  { key: "match", label: "Match" },
];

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


  const q = useQuery({
    queryKey: qk.srpe.teamDashboard(),
    queryFn: () => getTeamLoadDashboard(),
    enabled: canViewTeam,
  });

  const view = q.data ? q.data[variant] : null;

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

          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <KPI label={`Team avg acute (7d) · ${variant}`} value={view.team_avg_acute.toLocaleString()} />
            <KPI label={`Team avg chronic (28d) · ${variant}`} value={view.team_avg_chronic.toLocaleString()} />
            <KPI
              label={`Team avg ACWR · ${variant}`}
              value={view.team_avg_acwr !== null ? view.team_avg_acwr.toFixed(2) : "—"}
            />
            <KPI label="High risk" value={view.high_risk_count} tone="red" />
            <KPI label="Moderate risk" value={view.moderate_risk_count} tone="amber" />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Player load ({variant})</CardTitle>
            </CardHeader>
            <CardContent>
              {view.rows.length === 0 || view.rows.every((r) => r.acute_7d === 0 && r.chronic_28d === 0) ? (
                <EmptyState
                  icon={Activity}
                  title={`No ${variant === "combined" ? "" : variant + " "}sRPE data yet`}
                  description="Players will appear here once attendance is marked and RPE is submitted."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Player</TableHead>
                      <TableHead className="text-right">Weekly</TableHead>
                      <TableHead className="text-right">Acute (7d)</TableHead>
                      <TableHead className="text-right">Chronic (28d)</TableHead>
                      <TableHead className="text-right">ACWR</TableHead>
                      <TableHead className="text-right">Monotony</TableHead>
                      <TableHead className="text-right">Strain</TableHead>
                      <TableHead>Risk</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {view.rows.map((r) => (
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
                        <TableCell className="text-right font-mono">
                          {r.weekly_load.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {r.acute_7d.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {r.chronic_28d.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {r.acwr !== null ? r.acwr.toFixed(2) : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {r.monotony !== null ? r.monotony.toFixed(2) : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {r.strain !== null ? r.strain.toLocaleString() : "—"}
                        </TableCell>
                        <TableCell>{riskBadge(r.risk)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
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
    tone === "red"
      ? "text-destructive"
      : tone === "amber"
        ? "text-amber-600"
        : "text-foreground";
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
              description="Enjoy your rest 💪 — sRPE opens on training or match days after your session ends."
            />
          ) : items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              You were marked unavailable for today&rsquo;s session — nothing to rate.
            </p>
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
