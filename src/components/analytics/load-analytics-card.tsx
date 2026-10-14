import { useState } from "react";
import { chartTooltipProps } from "@/components/common/chart-tooltip";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { qk } from "@/lib/query-keys";
import { getPlayerLoadAnalytics, type LoadVariant, type LoadMetrics } from "@/lib/srpe.functions";
import {
  RELIABILITY_HINT,
  RELIABILITY_LABEL,
  compliancePct,
  reliabilityBadgeClass,
  reliabilityGap,
  type LoadDataQuality,
  type LoadReliability,
} from "@/lib/load-reliability.shared";

function riskColor(risk: "low" | "moderate" | "high") {
  if (risk === "high") return "bg-destructive text-destructive-foreground";
  if (risk === "moderate") return "bg-amber-500/15 text-amber-600 border border-amber-500/30";
  return "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30";
}

function acwrColor(flag: "low" | "ok" | "high" | "very_high" | null) {
  if (flag === "very_high") return "bg-destructive text-destructive-foreground";
  if (flag === "high" || flag === "low")
    return "bg-amber-500/15 text-amber-600 border border-amber-500/30";
  if (flag === "ok") return "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30";
  return "";
}

function ReliabilityBanner({
  reliability,
  quality,
}: {
  reliability: LoadReliability;
  quality: LoadDataQuality;
}) {
  const gap = reliabilityGap(quality);
  return (
    <div className="rounded-lg border border-border/60 bg-muted/40 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge className={reliabilityBadgeClass(reliability)}>
          {RELIABILITY_LABEL[reliability]} data
        </Badge>
        <span className="text-xs text-muted-foreground">{RELIABILITY_HINT[reliability]}</span>
      </div>
      <div className="mt-1.5 text-xs text-muted-foreground">
        Last 28 days: {quality.answeredDays} answered of {quality.expectedDays} expected session
        days ({compliancePct(quality)}) · {quality.spanDays} days of history ·{" "}
        {quality.weeksCovered} full week(s)
        {gap ? ` · Needs: ${gap}` : ""}
      </div>
    </div>
  );
}

const VARIANTS: Array<{ key: LoadVariant; label: string }> = [
  { key: "combined", label: "Combined" },
  { key: "training", label: "Training" },
  { key: "match", label: "Match" },
];

export function LoadAnalyticsCard({ playerId }: { playerId: string }) {
  const [variant, setVariant] = useState<LoadVariant>("combined");
  const q = useQuery({
    queryKey: qk.analytics.load(playerId),
    queryFn: () => getPlayerLoadAnalytics({ data: { playerId } }),
  });

  const metrics: LoadMetrics | null = q.data ? q.data[variant] : null;
  const hasAny = !!q.data && q.data.combined.totals.sessions > 0;

  return (
    <Card className="lg:col-span-3">
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm">Training load analytics</CardTitle>
        </div>
        {q.data && hasAny && (
          <div className="flex rounded-md border border-border p-0.5">
            {VARIANTS.map((v) => (
              <button
                key={v.key}
                type="button"
                onClick={() => setVariant(v.key)}
                className={`rounded-sm px-2.5 py-1 text-xs font-medium transition ${
                  variant === v.key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <LoadingRows rows={4} />
        ) : q.error ? (
          <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
        ) : !q.data || !metrics ? null : !hasAny ? (
          <EmptyState
            icon={Activity}
            title="No training load data yet"
            description="Once attendance is marked and players submit RPE, load metrics will appear here."
          />
        ) : (
          <div className="flex flex-col gap-6">
            {q.data.data_quality && q.data.reliability ? (
              <ReliabilityBanner reliability={q.data.reliability} quality={q.data.data_quality} />
            ) : null}

            {(q.data.reliability ?? "insufficient") === "insufficient" ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Metric label="Acute (7d)" value={metrics.acute_7d.toLocaleString()} />
                <Metric label="Chronic (28d)" value={metrics.chronic_28d.toLocaleString()} />
                <Metric label="Weekly load" value={metrics.weekly_load.toLocaleString()} />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
                  <Metric label="Acute (7d)" value={metrics.acute_7d.toLocaleString()} />
                  <Metric label="Chronic (28d)" value={metrics.chronic_28d.toLocaleString()} />
                  <Metric
                    label="ACWR"
                    value={
                      <div className="flex items-center gap-2">
                        <span>{metrics.acwr !== null ? metrics.acwr.toFixed(2) : "—"}</span>
                        {metrics.risk.acwr_flag && (
                          <Badge className={acwrColor(metrics.risk.acwr_flag)}>
                            {metrics.risk.acwr_flag}
                          </Badge>
                        )}
                      </div>
                    }
                  />
                  <Metric label="Weekly load" value={metrics.weekly_load.toLocaleString()} />
                  <Metric
                    label="Monotony"
                    value={metrics.monotony !== null ? metrics.monotony.toFixed(2) : "—"}
                  />
                  <Metric
                    label="Strain"
                    value={metrics.strain !== null ? metrics.strain.toLocaleString() : "—"}
                  />
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-muted-foreground">Overall risk:</span>
                  <Badge className={riskColor(metrics.risk.overall)}>{metrics.risk.overall}</Badge>
                  <span className="text-muted-foreground">
                    · {metrics.totals.sessions} sessions, total load{" "}
                    {metrics.totals.total_load.toLocaleString()}
                  </span>
                </div>
              </>
            )}


            <div>
              <div className="mb-1 text-xs uppercase tracking-wider text-muted-foreground">
                Daily load — last 30 days ({variant})
              </div>
              {metrics.daily.some((d) => d.load > 0) ? (
                <ResponsiveContainer width="100%" height={180}>
                  <AreaChart data={metrics.daily}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10 }}
                      tickFormatter={(v) => v.slice(5)}
                    />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip {...chartTooltipProps} />
                    <Area
                      type="monotone"
                      dataKey="load"
                      stroke="var(--primary)"
                      fill="color-mix(in oklab, var(--primary) 15%, transparent)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <p className="rounded-md border border-dashed border-border/60 px-3 py-6 text-center text-xs text-muted-foreground">
                  No {variant === "combined" ? "" : variant + " "}load in the last 30 days.
                </p>
              )}
            </div>

            <div>
              <div className="mb-1 text-xs uppercase tracking-wider text-muted-foreground">
                Weekly load — last 12 weeks ({variant})
              </div>
              {metrics.weekly.length > 0 ? (
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={metrics.weekly}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip {...chartTooltipProps} />
                    <Bar dataKey="load" fill="var(--primary)" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="rounded-md border border-dashed border-border/60 px-3 py-6 text-center text-xs text-muted-foreground">
                  No weekly {variant} data yet.
                </p>
              )}
            </div>

            {q.data.recent.length > 0 && (
              <div>
                <div className="mb-1 text-xs uppercase tracking-wider text-muted-foreground">
                  Recent submissions
                </div>
                <ul className="flex flex-col gap-1.5">
                  {q.data.recent.slice(0, 8).map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2 text-sm"
                    >
                      <div className="flex flex-col leading-tight">
                        <span className="font-medium">
                          {r.session_date} · {r.session_type}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {r.duration_minutes} min · RPE {r.rpe}
                        </span>
                      </div>
                      <span className="font-mono text-sm">{Math.round(r.session_load)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border/60 bg-card/50 px-3 py-2.5">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-lg font-semibold">{value}</div>
    </div>
  );
}
