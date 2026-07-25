import { useQuery } from "@tanstack/react-query";
import { chartTooltipProps } from "@/components/common/chart-tooltip";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Bandage } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { qk } from "@/lib/query-keys";
import { getPlayerInjuryAnalytics } from "@/lib/analytics.functions";
import { InjurySeverityBadge, InjuryStatusBadge } from "@/components/injuries/injury-badges";
import { AvailabilityBadge } from "@/components/players/availability-badge";

const STATE_COLORS: Record<string, string> = {
  available: "hsl(160 84% 39%)",
  modified_training: "hsl(38 92% 50%)",
  unavailable: "hsl(215 15% 55%)",
  injured: "hsl(0 84% 60%)",
  suspended: "hsl(270 60% 55%)",
};

export function InjuryAnalyticsCard({ playerId }: { playerId: string }) {
  const q = useQuery({
    queryKey: qk.analytics.injury(playerId),
    queryFn: () => getPlayerInjuryAnalytics({ data: { playerId } }),
  });

  return (
    <Card className="lg:col-span-3">
      <CardHeader className="flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <Bandage className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm">Injury analytics</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        {q.isLoading ? (
          <LoadingRows rows={4} />
        ) : q.error ? (
          <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
        ) : !q.data ? null : (
          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Metric label="Total injuries" value={q.data.totals.total} />
              <Metric
                label="Open"
                value={q.data.totals.open}
                tone={q.data.totals.open > 0 ? "danger" : undefined}
              />
              <Metric label="Days unavailable" value={q.data.totals.days_unavailable} tone="warn" />
              <Metric
                label="Current status"
                value={<AvailabilityBadge state={q.data.totals.current_status} />}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <ChartBox title="Injury timeline">
                {q.data.timeline.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No injuries recorded.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {q.data.timeline.slice(0, 8).map((t) => (
                      <li
                        key={t.id}
                        className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2 text-sm"
                      >
                        <div className="flex flex-col leading-tight">
                          <span className="font-medium">{t.injury_type}</span>
                          <span className="text-xs text-muted-foreground">
                            {t.body_area ?? "—"} · {t.injured_on}
                            {t.actual_return_date ? ` → ${t.actual_return_date}` : ""}
                            {t.duration_days != null ? ` · ${t.duration_days}d` : ""}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <InjurySeverityBadge severity={t.severity} />
                          <InjuryStatusBadge status={t.status} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </ChartBox>

              <ChartBox title="Availability distribution (days)">
                {q.data.availability_distribution.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No availability records.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie
                        data={q.data.availability_distribution}
                        dataKey="days"
                        nameKey="state"
                        outerRadius={70}
                        innerRadius={35}
                      >
                        {q.data.availability_distribution.map((d) => (
                          <Cell key={d.state} fill={STATE_COLORS[d.state] ?? "hsl(215 15% 55%)"} />
                        ))}
                      </Pie>
                      <Tooltip {...chartTooltipProps} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
                <ul className="mt-2 flex flex-wrap gap-2">
                  {q.data.availability_distribution.map((d) => (
                    <li key={d.state} className="flex items-center gap-1.5 text-xs">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: STATE_COLORS[d.state] ?? "hsl(215 15% 55%)" }}
                      />
                      <span className="capitalize text-muted-foreground">
                        {d.state.replace("_", " ")}
                      </span>
                      <span className="font-medium">{d.days}d</span>
                    </li>
                  ))}
                </ul>
              </ChartBox>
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
  tone,
}: {
  label: string;
  value: React.ReactNode;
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
      <div className={`mt-1 text-lg font-semibold ${cls}`}>{value}</div>
    </div>
  );
}

function ChartBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="mb-2 text-xs font-medium text-muted-foreground">{title}</div>
      {children}
    </div>
  );
}
