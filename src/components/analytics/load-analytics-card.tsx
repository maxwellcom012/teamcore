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
import { qk } from "@/lib/query-keys";
import { getPlayerLoadAnalytics } from "@/lib/srpe.functions";

function riskColor(risk: "low" | "moderate" | "high") {
  if (risk === "high") return "bg-destructive text-destructive-foreground";
  if (risk === "moderate") return "bg-amber-500/15 text-amber-600 border border-amber-500/30";
  return "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30";
}

function acwrColor(flag: "low" | "ok" | "high" | "very_high" | null) {
  if (flag === "very_high") return "bg-destructive text-destructive-foreground";
  if (flag === "high" || flag === "low") return "bg-amber-500/15 text-amber-600 border border-amber-500/30";
  if (flag === "ok") return "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30";
  return "";
}

export function LoadAnalyticsCard({ playerId }: { playerId: string }) {
  const q = useQuery({
    queryKey: qk.analytics.load(playerId),
    queryFn: () => getPlayerLoadAnalytics({ data: { playerId } }),
  });

  return (
    <Card className="lg:col-span-3">
      <CardHeader className="flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm">Training load analytics</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <LoadingRows rows={4} />
        ) : q.error ? (
          <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
        ) : !q.data ? null : (
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
              <Metric label="Acute (7d)" value={q.data.acute_7d.toLocaleString()} />
              <Metric label="Chronic (28d)" value={q.data.chronic_28d.toLocaleString()} />
              <Metric
                label="ACWR"
                value={
                  <div className="flex items-center gap-2">
                    <span>{q.data.acwr !== null ? q.data.acwr.toFixed(2) : "—"}</span>
                    {q.data.risk.acwr_flag && (
                      <Badge className={acwrColor(q.data.risk.acwr_flag)}>
                        {q.data.risk.acwr_flag}
                      </Badge>
                    )}
                  </div>
                }
              />
              <Metric label="Weekly load" value={q.data.weekly_load.toLocaleString()} />
              <Metric
                label="Monotony"
                value={q.data.monotony !== null ? q.data.monotony.toFixed(2) : "—"}
              />
              <Metric
                label="Strain"
                value={q.data.strain !== null ? q.data.strain.toLocaleString() : "—"}
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Overall risk:</span>
              <Badge className={riskColor(q.data.risk.overall)}>{q.data.risk.overall}</Badge>
              <span className="text-muted-foreground">
                · {q.data.totals.sessions} sessions, total load {q.data.totals.total_load.toLocaleString()}
              </span>
            </div>

            <div>
              <div className="mb-1 text-xs uppercase tracking-wider text-muted-foreground">
                Daily load — last 30 days
              </div>
              <ResponsiveContainer width="100%" height={180}>
                <AreaChart data={q.data.daily}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => v.slice(5)} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="load" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.15)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div>
              <div className="mb-1 text-xs uppercase tracking-wider text-muted-foreground">
                Weekly load — last 12 weeks
              </div>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={q.data.weekly}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="load" fill="hsl(var(--primary))" />
                </BarChart>
              </ResponsiveContainer>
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
                        <span className="font-medium">{r.session_date} · {r.session_type}</span>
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
