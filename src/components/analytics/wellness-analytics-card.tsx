import { useQuery } from "@tanstack/react-query";
import { chartTooltipProps } from "@/components/common/chart-tooltip";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { HeartPulse } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { BandBadge, RiskBadge, ScoreBadge, TrendBadge } from "@/components/wellness/score-badge";
import { qk } from "@/lib/query-keys";
import { getPlayerWellnessAnalytics } from "@/lib/analytics.functions";

const BAND_COLORS: Record<string, string> = {
  green: "hsl(160 84% 39%)",
  amber: "hsl(38 92% 50%)",
  red: "hsl(0 84% 60%)",
};

export function WellnessAnalyticsCard({ playerId }: { playerId: string }) {
  const q = useQuery({
    queryKey: qk.analytics.wellness(playerId),
    queryFn: () => getPlayerWellnessAnalytics({ data: { playerId } }),
  });

  return (
    <Card className="lg:col-span-3">
      <CardHeader className="flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <HeartPulse className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm">Wellness analytics</CardTitle>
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
              <Metric
                label="Latest score"
                value={
                  <div className="flex items-center gap-2">
                    <ScoreBadge
                      score={q.data.latest?.score ?? null}
                      thresholds={q.data.thresholds}
                    />
                    <BandBadge band={q.data.latest?.band ?? null} />
                  </div>
                }
              />
              <Metric label="Risk" value={<RiskBadge band={q.data.latest?.band ?? null} />} />
              <Metric label="Trend (7d vs prev 7d)" value={<TrendBadge trend={q.data.trend} />} />
              <Metric label="7-day avg" value={q.data.avg7 ?? "—"} />
              <Metric label="28-day avg" value={q.data.avg28 ?? "—"} />
              <Metric label="Latest date" value={q.data.latest?.date ?? "—"} />
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <ChartBox title="Daily trend (30d)">
                <ResponsiveContainer width="100%" height={180}>
                  <AreaChart data={q.data.daily}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10 }}
                      tickFormatter={(d) => d.slice(5)}
                    />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                    <Tooltip {...chartTooltipProps} />
                    <Area
                      type="monotone"
                      dataKey="score"
                      stroke="var(--primary)"
                      fill="color-mix(in oklab, var(--primary) 20%, transparent)"
                      connectNulls
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartBox>

              <ChartBox title="Rolling 7-day avg (30d)">
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={q.data.rolling7}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10 }}
                      tickFormatter={(d) => d.slice(5)}
                    />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                    <Tooltip {...chartTooltipProps} />
                    <Line
                      type="monotone"
                      dataKey="avg7"
                      stroke="var(--primary)"
                      dot={false}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </ChartBox>

              <ChartBox title="Band distribution (28d)">
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: "green", value: q.data.distribution.green },
                        { name: "amber", value: q.data.distribution.amber },
                        { name: "red", value: q.data.distribution.red },
                      ]}
                      dataKey="value"
                      nameKey="name"
                      outerRadius={60}
                      innerRadius={30}
                    >
                      {["green", "amber", "red"].map((k) => (
                        <Cell key={k} fill={BAND_COLORS[k]} />
                      ))}
                    </Pie>
                    <Tooltip {...chartTooltipProps} />
                  </PieChart>
                </ResponsiveContainer>
              </ChartBox>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Metric label="Green days (28d)" value={q.data.distribution.green} tone="ok" />
              <Metric label="Amber days (28d)" value={q.data.distribution.amber} tone="warn" />
              <Metric label="Red days (28d)" value={q.data.distribution.red} tone="danger" />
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
