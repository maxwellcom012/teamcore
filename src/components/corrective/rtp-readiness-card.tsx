import { useQuery } from "@tanstack/react-query";
import { Activity, ShieldAlert, HeartPulse, Bandage, Dumbbell } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { qk } from "@/lib/query-keys";
import { getRtpReadiness, type RtpReadiness } from "@/lib/corrective.functions";

function levelBadge(level: RtpReadiness["level"]) {
  if (level === "ready") {
    return (
      <Badge className="bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
        ready
      </Badge>
    );
  }
  if (level === "monitor") {
    return (
      <Badge className="bg-amber-500/15 text-amber-600 border border-amber-500/30">monitor</Badge>
    );
  }
  return <Badge className="bg-destructive text-destructive-foreground">not ready</Badge>;
}

export function RtpReadinessCard({ playerId }: { playerId: string }) {
  const q = useQuery({
    queryKey: qk.corrective.rtpReadiness(playerId),
    queryFn: () => getRtpReadiness({ data: { playerId } }),
  });

  return (
    <Card className="lg:col-span-3">
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm">Return-to-Play readiness</CardTitle>
        </div>
        {q.data && levelBadge(q.data.level)}
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <LoadingRows rows={3} />
        ) : q.error ? (
          <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
        ) : !q.data ? (
          <EmptyState
            icon={ShieldAlert}
            title="No readiness data"
            description="Not enough data yet."
          />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Metric label="Overall" value={`${q.data.overall}/100`} highlight />
              <Metric icon={Bandage} label="Injury" value={`${q.data.components.injury}`} />
              <Metric icon={HeartPulse} label="Wellness" value={`${q.data.components.wellness}`} />
              <Metric icon={Activity} label="Load" value={`${q.data.components.load}`} />
              <Metric
                icon={Dumbbell}
                label="Corrective"
                value={`${q.data.components.corrective}`}
              />
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <FactorPanel title="Injury">
                {q.data.factors.open_injury ? (
                  <ul className="space-y-1 text-xs">
                    <li>
                      <strong>{q.data.factors.open_injury.type}</strong> ·{" "}
                      <span className="capitalize">
                        {q.data.factors.open_injury.severity.replace("_", " ")}
                      </span>{" "}
                      · <span className="capitalize">{q.data.factors.open_injury.status}</span>
                    </li>
                    <li>
                      Expected return:{" "}
                      {q.data.factors.open_injury.expected_return_date ?? "not set"}
                    </li>
                    {q.data.factors.open_injury.days_to_expected !== null && (
                      <li>
                        {q.data.factors.open_injury.days_to_expected > 0
                          ? `${q.data.factors.open_injury.days_to_expected}d until expected return`
                          : `${-q.data.factors.open_injury.days_to_expected}d past expected return`}
                      </li>
                    )}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">No open injury.</p>
                )}
              </FactorPanel>
              <FactorPanel title="Wellness (7d)">
                <ul className="space-y-1 text-xs">
                  <li>Avg score: {q.data.factors.wellness.avg7 ?? "—"}</li>
                  <li>Red-flag days: {q.data.factors.wellness.red_flag_days}</li>
                </ul>
              </FactorPanel>
              <FactorPanel title="Training load">
                <ul className="space-y-1 text-xs">
                  <li>
                    ACWR: {q.data.factors.load.acwr?.toFixed(2) ?? "—"}{" "}
                    {q.data.factors.load.in_safe_zone && (
                      <Badge variant="outline" className="ml-1 text-[10px]">
                        safe
                      </Badge>
                    )}
                  </li>
                  <li>Monotony: {q.data.factors.load.monotony?.toFixed(2) ?? "—"}</li>
                  <li>Strain: {q.data.factors.load.strain?.toLocaleString() ?? "—"}</li>
                </ul>
              </FactorPanel>
              <FactorPanel title="Corrective compliance">
                <ul className="space-y-1 text-xs">
                  <li>Completion: {q.data.factors.corrective.completion_pct}%</li>
                  <li>Adherence: {q.data.factors.corrective.adherence_pct}%</li>
                  <li>
                    Risk:{" "}
                    <span className="capitalize">{q.data.factors.corrective.compliance_risk}</span>
                  </li>
                </ul>
              </FactorPanel>
            </div>

            <div className="rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-xs text-amber-900 dark:text-amber-200">
              <strong>Decision-support only.</strong>{" "}
              {q.data.notice.replace("Decision-support only. ", "")}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Metric({
  label,
  value,
  icon: Icon,
  highlight,
}: {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border border-border/60 px-3 py-2.5 ${highlight ? "bg-accent" : "bg-card/50"}`}
    >
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        {Icon && <Icon className="h-3 w-3" />}
        {label}
      </div>
      <div className={`mt-0.5 font-semibold ${highlight ? "text-xl" : "text-lg"}`}>{value}</div>
    </div>
  );
}

function FactorPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-border/60 bg-card/40 px-3 py-2">
      <div className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">{title}</div>
      {children}
    </div>
  );
}
