import { createFileRoute, Link } from "@tanstack/react-router";
import { chartTooltipProps } from "@/components/common/chart-tooltip";

import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Bandage, Download, AlertTriangle } from "lucide-react";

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
import { getTeamInjuryDashboard } from "@/lib/analytics.functions";
import { usePermissions } from "@/hooks/use-permissions";
import { downloadXlsx } from "@/lib/xlsx-export";

export const Route = createFileRoute("/_authenticated/injuries/dashboard")({
  component: InjuryDashboardPage,
});

function InjuryDashboardPage() {
  const { hasAnyPermission } = usePermissions();
  const canExport = hasAnyPermission(["injuries.manage", "injuries.export"]);

  const q = useQuery({
    queryKey: qk.injuries.dashboard(),
    queryFn: () => getTeamInjuryDashboard(),
  });

  const handleExport = () => {
    if (!q.data) return;
    const d = q.data;
    downloadXlsx(`injuries-report_${d.from_date}_to_${d.to_date}`, [
      {
        name: "Summary",
        rows: [
          { Metric: "Window from", Value: d.from_date },
          { Metric: "Window to", Value: d.to_date },
          { Metric: "Active injuries", Value: d.active_count },
          { Metric: "Overdue return", Value: d.overdue_count },
          { Metric: "Total days lost (window)", Value: d.total_days_lost },
          { Metric: "Upcoming RTP (30d)", Value: d.upcoming_returns.length },
        ],
        colWidths: [30, 20],
      },
      {
        name: "Severity",
        rows: d.severity_distribution.map((r) => ({ Severity: r.severity, Count: r.count })),
      },
      {
        name: "Monthly trend",
        rows: d.monthly_trend.map((r) => ({ Month: r.month, "New injuries": r.new_injuries })),
      },
      {
        name: "Overdue RTP",
        rows: d.overdue.map((r) => ({
          Player: r.player_name,
          Injury: r.injury_type,
          Severity: r.severity,
          Status: r.status,
          "Expected return": r.expected_return_date,
          "Days overdue": r.days_overdue,
        })),
        colWidths: [24, 18, 12, 12, 14, 12],
      },
      {
        name: "Upcoming RTP",
        rows: d.upcoming_returns.map((r) => ({
          Player: r.player_name,
          Injury: r.injury_type,
          Severity: r.severity,
          "Expected return": r.expected_return_date,
          "Days until": r.days_until,
        })),
        colWidths: [24, 18, 12, 14, 12],
      },
      {
        name: "Incidence by position",
        rows: d.incidence_by_position.map((r) => ({
          Position: r.position,
          Injuries: r.injuries,
          Participations: r.participations,
          "Incidence per 100": r.incidence_per_100 ?? "",
        })),
        colWidths: [14, 10, 16, 18],
      },
    ]);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Injuries"
        title="Team Injury Dashboard"
        description={q.data ? `Window: ${q.data.from_date} → ${q.data.to_date}` : "Loading…"}
        actions={
          canExport && q.data ? (
            <Button size="sm" variant="outline" onClick={handleExport}>
              <Download className="mr-1.5 h-4 w-4" />
              Export Excel
            </Button>
          ) : undefined
        }
      />

      {q.isLoading ? (
        <LoadingRows rows={6} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : !q.data ? null : q.data.active_count === 0 &&
        q.data.total_days_lost === 0 &&
        q.data.monthly_trend.length === 0 ? (
        <Card>
          <CardContent className="py-8">
            <EmptyState
              icon={Bandage}
              title="No injuries recorded"
              description="Report an injury to populate this dashboard."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <KPI label="Active injuries" value={q.data.active_count} />
            <KPI label="Overdue return" value={q.data.overdue_count} tone="red" />
            <KPI label="Days lost (window)" value={q.data.total_days_lost.toLocaleString()} />
            <KPI label="Upcoming RTP (30d)" value={q.data.upcoming_returns.length} tone="amber" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Severity distribution</CardTitle>
              </CardHeader>
              <CardContent>
                {q.data.severity_distribution.length === 0 ? (
                  <EmptyState
                    icon={Bandage}
                    title="No data"
                    description="No injuries in this window."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Severity</TableHead>
                        <TableHead className="text-right">Count</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {q.data.severity_distribution.map((r) => (
                        <TableRow key={r.severity}>
                          <TableCell className="capitalize">
                            {r.severity.replace("_", " ")}
                          </TableCell>
                          <TableCell className="text-right font-mono">{r.count}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Monthly injury trend</CardTitle>
              </CardHeader>
              <CardContent>
                {q.data.monthly_trend.length === 0 ? (
                  <EmptyState
                    icon={Bandage}
                    title="No trend data"
                    description="Not enough data to plot a trend."
                  />
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={q.data.monthly_trend}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                      <Tooltip {...chartTooltipProps} />
                      <Bar dataKey="new_injuries" fill="hsl(var(--destructive))" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              <CardTitle className="text-sm">
                Overdue return-to-play ({q.data.overdue.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {q.data.overdue.length === 0 ? (
                <EmptyState
                  icon={Bandage}
                  title="No overdue returns"
                  description="All open injuries are on track with their expected return date."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Player</TableHead>
                      <TableHead>Injury</TableHead>
                      <TableHead>Severity</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Expected</TableHead>
                      <TableHead className="text-right">Days overdue</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {q.data.overdue.map((r) => (
                      <TableRow key={r.injury_id}>
                        <TableCell>
                          <Link
                            to="/players/$id"
                            params={{ id: r.player_id }}
                            className="hover:underline"
                          >
                            {r.player_name}
                          </Link>
                        </TableCell>
                        <TableCell>{r.injury_type}</TableCell>
                        <TableCell className="capitalize">{r.severity.replace("_", " ")}</TableCell>
                        <TableCell className="capitalize">{r.status}</TableCell>
                        <TableCell>{r.expected_return_date}</TableCell>
                        <TableCell className="text-right font-mono">
                          <Badge variant="destructive">{r.days_overdue}d</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Upcoming return-to-play (next 30 days)</CardTitle>
            </CardHeader>
            <CardContent>
              {q.data.upcoming_returns.length === 0 ? (
                <EmptyState
                  icon={Bandage}
                  title="No upcoming returns"
                  description="No expected returns in the next 30 days."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Player</TableHead>
                      <TableHead>Injury</TableHead>
                      <TableHead>Severity</TableHead>
                      <TableHead>Expected</TableHead>
                      <TableHead className="text-right">Days until</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {q.data.upcoming_returns.map((r) => (
                      <TableRow key={r.injury_id}>
                        <TableCell>
                          <Link
                            to="/players/$id"
                            params={{ id: r.player_id }}
                            className="hover:underline"
                          >
                            {r.player_name}
                          </Link>
                        </TableCell>
                        <TableCell>{r.injury_type}</TableCell>
                        <TableCell className="capitalize">{r.severity.replace("_", " ")}</TableCell>
                        <TableCell>{r.expected_return_date}</TableCell>
                        <TableCell className="text-right font-mono">{r.days_until}d</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Incidence by position</CardTitle>
              <p className="text-xs text-muted-foreground">
                Incidence = injuries ÷ attendance participations × 100 (per position).
              </p>
            </CardHeader>
            <CardContent>
              {q.data.incidence_by_position.length === 0 ? (
                <EmptyState
                  icon={Bandage}
                  title="No positional data"
                  description="Assign positions and record attendance to compute incidence."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Position</TableHead>
                      <TableHead className="text-right">Injuries</TableHead>
                      <TableHead className="text-right">Participations</TableHead>
                      <TableHead className="text-right">Incidence / 100</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {q.data.incidence_by_position.map((r) => (
                      <TableRow key={r.position}>
                        <TableCell className="capitalize">{r.position}</TableCell>
                        <TableCell className="text-right font-mono">{r.injuries}</TableCell>
                        <TableCell className="text-right font-mono">{r.participations}</TableCell>
                        <TableCell className="text-right font-mono">
                          {r.incidence_per_100 !== null ? r.incidence_per_100.toFixed(2) : "—"}
                        </TableCell>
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
  const cls =
    tone === "red" ? "text-destructive" : tone === "amber" ? "text-amber-600" : "text-foreground";
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${cls}`}>{value}</div>
    </div>
  );
}
