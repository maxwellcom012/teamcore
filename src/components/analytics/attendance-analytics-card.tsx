import { useQuery } from "@tanstack/react-query";
import { chartTooltipProps } from "@/components/common/chart-tooltip";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";
import { CalendarCheck } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { qk } from "@/lib/query-keys";
import { getPlayerAttendanceAnalytics } from "@/lib/analytics.functions";

export function AttendanceAnalyticsCard({ playerId }: { playerId: string }) {
  const q = useQuery({
    queryKey: qk.analytics.attendance(playerId),
    queryFn: () => getPlayerAttendanceAnalytics({ data: { playerId } }),
  });

  return (
    <Card className="lg:col-span-3">
      <CardHeader className="flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarCheck className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-sm">Attendance analytics</CardTitle>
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
              <Metric
                label="Attendance %"
                value={
                  q.data.totals.attendance_pct != null ? `${q.data.totals.attendance_pct}%` : "—"
                }
                tone="ok"
              />
              <Metric label="Present" value={q.data.totals.present} tone="ok" />
              <Metric label="Late" value={q.data.totals.late} tone="warn" />
              <Metric label="Absent" value={q.data.totals.absent} tone="danger" />
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <ChartBox title="Attendance trend (30 sessions)">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={q.data.trend}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10 }}
                      tickFormatter={(d) => d.slice(5)}
                    />
                    <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                    <Tooltip {...chartTooltipProps} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar dataKey="present" stackId="a" fill="hsl(160 84% 39%)" />
                    <Bar dataKey="late" stackId="a" fill="hsl(38 92% 50%)" />
                    <Bar dataKey="absent" stackId="a" fill="hsl(0 84% 60%)" />
                    <Bar dataKey="excused" stackId="a" fill="hsl(210 60% 55%)" />
                    <Bar dataKey="injured" stackId="a" fill="hsl(340 70% 55%)" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartBox>
              <ChartBox title="Attendance by session type">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart
                    data={[
                      {
                        type: "Training",
                        present: q.data.by_type.training.present,
                        missed: Math.max(
                          0,
                          q.data.by_type.training.total - q.data.by_type.training.present,
                        ),
                      },
                      {
                        type: "Match",
                        present: q.data.by_type.match.present,
                        missed: Math.max(
                          0,
                          q.data.by_type.match.total - q.data.by_type.match.present,
                        ),
                      },
                    ]}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="type" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                    <Tooltip {...chartTooltipProps} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Bar dataKey="present" stackId="b" fill="hsl(160 84% 39%)" />
                    <Bar dataKey="missed" stackId="b" fill="hsl(0 84% 60%)" />
                  </BarChart>
                </ResponsiveContainer>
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
