import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Download,
  AlertTriangle,
  Clock,
  CheckCircle2,
  ClipboardList,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import { getTeamCorrectiveDashboard } from "@/lib/corrective.functions";
import { ComplianceRiskBadge } from "@/components/corrective/compliance-risk-badge";
import { downloadXlsx } from "@/lib/xlsx-export";

export const Route = createFileRoute("/_authenticated/corrective-programs/dashboard")({
  component: DashboardPage,
});

function DashboardPage() {
  const { hasAnyPermission, isModuleActive } = usePermissions();
  const injuriesActive = isModuleActive("injuries");
  const canExport = hasAnyPermission(["corrective.export", "corrective.manage"]);
  const q = useQuery({
    queryKey: qk.corrective.dashboard(),
    queryFn: () => getTeamCorrectiveDashboard(),
  });

  const handleExport = () => {
    if (!q.data) return;
    const d = q.data;
    downloadXlsx(`corrective-report_${d.from_date}_to_${d.to_date}`, [
      {
        name: "Summary",
        rows: [
          { Metric: "Window from", Value: d.from_date },
          { Metric: "Window to", Value: d.to_date },
          { Metric: "Total assignments", Value: d.totals.total_assignments },
          { Metric: "Active", Value: d.totals.active },
          { Metric: "Completed", Value: d.totals.completed },
          { Metric: "Cancelled", Value: d.totals.cancelled },
          { Metric: "Overdue", Value: d.totals.overdue },
          { Metric: "Team completion rate", Value: d.team_completion_rate ?? "" },
          { Metric: "Team adherence rate", Value: d.team_adherence_rate ?? "" },
          { Metric: "Overdue rate", Value: d.overdue_rate ?? "" },
        ],
        colWidths: [28, 16],
      },
      {
        name: "By position",
        rows: d.compliance_by_position.map((r) => ({
          Position: r.position,
          Players: r.players,
          "Avg completion %": r.avg_completion_pct ?? "",
          "Avg adherence %": r.avg_adherence_pct ?? "",
          Overdue: r.overdue,
        })),
      },
      {
        name: "By injury type",
        rows: d.compliance_by_injury_type.map((r) => ({
          "Injury type": r.injury_type,
          Assignments: r.assignments,
          Completed: r.completed,
          Overdue: r.overdue,
          "Avg completion %": r.avg_completion_pct ?? "",
        })),
      },
      {
        name: "Active assignments",
        rows: d.active_assignments.map((r) => ({
          Player: r.player_name,
          Program: r.program_name,
          Status: r.status,
          "Completion %": r.completion_pct,
          "Adherence %": r.adherence_pct ?? "",
          Risk: r.compliance_risk.level,
          Start: r.start_date,
          End: r.end_date ?? "",
          "Days overdue": r.days_overdue,
        })),
        colWidths: [24, 24, 12, 12, 12, 10, 12, 12, 12],
      },
      {
        name: "Overdue",
        rows: d.overdue_assignments.map((r) => ({
          Player: r.player_name,
          Program: r.program_name,
          "End date": r.end_date,
          "Days overdue": r.days_overdue,
          Risk: r.compliance_risk.level,
        })),
      },
      {
        name: "Recently completed",
        rows: d.recently_completed.map((r) => ({
          Player: r.player_name,
          Program: r.program_name,
          "Completion %": r.completion_pct,
          "Completed at": r.completed_at,
        })),
      },
      {
        name: "At-risk players",
        rows: d.at_risk_players.map((r) => ({
          Player: r.player_name,
          "Active assignments": r.active_assignments,
          Overdue: r.overdue,
          "Avg completion %": r.avg_completion_pct,
          Risk: r.compliance_risk.level,
        })),
      },
    ]);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Rehab"
        title="Team corrective dashboard"
        description={q.data ? `Window: ${q.data.from_date} → ${q.data.to_date}` : "Last 90 days"}
        actions={
          canExport && q.data ? (
            <Button size="sm" variant="outline" onClick={handleExport}>
              <Download className="mr-1.5 h-4 w-4" /> Export Excel
            </Button>
          ) : undefined
        }
      />

      {q.isLoading ? (
        <LoadingRows rows={6} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : !q.data ? null : q.data.totals.total_assignments === 0 ? (
        <Card>
          <CardContent className="py-8">
            <EmptyState
              icon={LayoutDashboard}
              title="No assignments in this window"
              description="Assign a corrective program to a player to populate this dashboard."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <KPI label="Total assignments" value={q.data.totals.total_assignments} />
            <KPI label="Active" value={q.data.totals.active} />
            <KPI
              label="Overdue"
              value={q.data.totals.overdue}
              tone={q.data.totals.overdue > 0 ? "red" : undefined}
            />
            <KPI
              label="Team completion"
              value={q.data.team_completion_rate !== null ? `${q.data.team_completion_rate}%` : "—"}
            />
            <KPI
              label="Team adherence"
              value={q.data.team_adherence_rate !== null ? `${q.data.team_adherence_rate}%` : "—"}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Weekly adherence trend</CardTitle>
              </CardHeader>
              <CardContent>
                {q.data.weekly_trend.length === 0 ? (
                  <EmptyState
                    icon={LayoutDashboard}
                    title="No trend"
                    description="Not enough data yet."
                  />
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart data={q.data.weekly_trend}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          background: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: 8,
                          color: "hsl(var(--popover-foreground))",
                          fontSize: 12,
                        }}
                        labelStyle={{ color: "hsl(var(--popover-foreground))" }}
                        itemStyle={{ color: "hsl(var(--popover-foreground))" }}
                      />
                      <Line type="monotone" dataKey="adherence_pct" stroke="hsl(var(--primary))" />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Scheduled vs completed (weekly)</CardTitle>
              </CardHeader>
              <CardContent>
                {q.data.weekly_trend.length === 0 ? (
                  <EmptyState
                    icon={LayoutDashboard}
                    title="No trend"
                    description="Not enough data yet."
                  />
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={q.data.weekly_trend}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip
                        cursor={{ fill: "hsl(var(--muted) / 0.3)" }}
                        contentStyle={{
                          background: "hsl(var(--popover))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: 8,
                          color: "hsl(var(--popover-foreground))",
                          fontSize: 12,
                        }}
                        labelStyle={{ color: "hsl(var(--popover-foreground))" }}
                        itemStyle={{ color: "hsl(var(--popover-foreground))" }}
                      />
                      <Bar dataKey="scheduled" fill="hsl(var(--muted-foreground))" />
                      <Bar dataKey="completed" fill="hsl(var(--primary))" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-center gap-2">
              <ClipboardList className="h-4 w-4 text-primary" />
              <CardTitle className="text-sm">
                Active assignments ({q.data.active_assignments.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {q.data.active_assignments.length === 0 ? (
                <EmptyState
                  icon={ClipboardList}
                  title="No active assignments"
                  description="Nothing pending or in progress right now."
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Player</TableHead>
                        <TableHead>Program</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Completion</TableHead>
                        <TableHead className="text-right">Adherence</TableHead>
                        <TableHead>Risk</TableHead>
                        <TableHead>Start</TableHead>
                        <TableHead>End</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {q.data.active_assignments.map((r) => (
                        <TableRow key={r.assignment_id}>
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
                            <Link
                              to="/corrective-programs/assignments/$id"
                              params={{ id: r.assignment_id }}
                              className="hover:underline"
                            >
                              {r.program_name}
                            </Link>
                          </TableCell>
                          <TableCell className="capitalize text-muted-foreground">
                            {r.status.replace("_", " ")}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {r.completion_pct}%
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {r.adherence_pct ?? "—"}%
                          </TableCell>
                          <TableCell>
                            <ComplianceRiskBadge
                              level={r.compliance_risk.level}
                              score={r.compliance_risk.score}
                            />
                          </TableCell>
                          <TableCell className="text-muted-foreground">{r.start_date}</TableCell>
                          <TableCell
                            className={
                              r.days_overdue > 0 ? "text-destructive" : "text-muted-foreground"
                            }
                          >
                            {r.end_date ?? "—"}
                            {r.days_overdue > 0 ? ` (${r.days_overdue}d late)` : ""}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex-row items-center gap-2">
                <Clock className="h-4 w-4 text-destructive" />
                <CardTitle className="text-sm">
                  Overdue ({q.data.overdue_assignments.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {q.data.overdue_assignments.length === 0 ? (
                  <EmptyState
                    icon={Clock}
                    title="Nothing overdue"
                    description="All active assignments are within their end date."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Player</TableHead>
                        <TableHead>Program</TableHead>
                        <TableHead className="text-right">Days overdue</TableHead>
                        <TableHead>Risk</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {q.data.overdue_assignments.map((r) => (
                        <TableRow key={r.assignment_id}>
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
                            <Link
                              to="/corrective-programs/assignments/$id"
                              params={{ id: r.assignment_id }}
                              className="hover:underline"
                            >
                              {r.program_name}
                            </Link>
                          </TableCell>
                          <TableCell className="text-right font-mono text-destructive">
                            {r.days_overdue}
                          </TableCell>
                          <TableCell>
                            <ComplianceRiskBadge
                              level={r.compliance_risk.level}
                              score={r.compliance_risk.score}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <CardTitle className="text-sm">
                  Recently completed ({q.data.recently_completed.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {q.data.recently_completed.length === 0 ? (
                  <EmptyState
                    icon={CheckCircle2}
                    title="No completions in the last 30 days"
                    description="Completed programs will appear here."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Player</TableHead>
                        <TableHead>Program</TableHead>
                        <TableHead className="text-right">Completion</TableHead>
                        <TableHead>Completed</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {q.data.recently_completed.map((r) => (
                        <TableRow key={r.assignment_id}>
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
                            <Link
                              to="/corrective-programs/assignments/$id"
                              params={{ id: r.assignment_id }}
                              className="hover:underline"
                            >
                              {r.program_name}
                            </Link>
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {r.completion_pct}%
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {r.completed_at.slice(0, 10)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              <CardTitle className="text-sm">
                At-risk players ({q.data.at_risk_players.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {q.data.at_risk_players.length === 0 ? (
                <EmptyState
                  icon={LayoutDashboard}
                  title="No at-risk players"
                  description="All monitored players are within compliance targets."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Player</TableHead>
                      <TableHead className="text-right">Completion</TableHead>
                      <TableHead className="text-right">Adherence</TableHead>
                      <TableHead className="text-right">Overdue</TableHead>
                      <TableHead className="text-right">Risk score</TableHead>
                      <TableHead>Risk</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {q.data.at_risk_players.map((r) => (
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
                          {r.avg_completion_pct}%
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {r.compliance_risk.factors.adherence_pct}%
                        </TableCell>
                        <TableCell className="text-right font-mono">{r.overdue}</TableCell>
                        <TableCell className="text-right font-mono">
                          {r.compliance_risk.score}
                        </TableCell>
                        <TableCell>
                          <ComplianceRiskBadge
                            level={r.compliance_risk.level}
                            score={r.compliance_risk.score}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Compliance by position</CardTitle>
              </CardHeader>
              <CardContent>
                {q.data.compliance_by_position.length === 0 ? (
                  <EmptyState
                    icon={LayoutDashboard}
                    title="No positional data"
                    description="Assign programs to players with positions to compute compliance."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Position</TableHead>
                        <TableHead className="text-right">Players</TableHead>
                        <TableHead className="text-right">Avg completion</TableHead>
                        <TableHead className="text-right">Avg adherence</TableHead>
                        <TableHead className="text-right">Overdue</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {q.data.compliance_by_position.map((r) => (
                        <TableRow key={r.position}>
                          <TableCell
                            className={
                              r.position === "unassigned"
                                ? "text-muted-foreground italic"
                                : "uppercase"
                            }
                          >
                            {r.position === "unassigned"
                              ? "Unassigned (no primary position)"
                              : r.position}
                          </TableCell>
                          <TableCell className="text-right font-mono">{r.players}</TableCell>
                          <TableCell className="text-right font-mono">
                            {r.avg_completion_pct ?? "—"}%
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {r.avg_adherence_pct ?? "—"}%
                          </TableCell>
                          <TableCell className="text-right font-mono">{r.overdue}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {injuriesActive && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Compliance by injury type</CardTitle>
                </CardHeader>
                <CardContent>
                  {q.data.compliance_by_injury_type.length === 0 ? (
                    <EmptyState
                      icon={LayoutDashboard}
                      title="No injury data"
                      description="Link assignments to injuries to populate this table."
                    />
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Injury type</TableHead>
                          <TableHead className="text-right">Assignments</TableHead>
                          <TableHead className="text-right">Avg completion</TableHead>
                          <TableHead className="text-right">Completed</TableHead>
                          <TableHead className="text-right">Overdue</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {q.data.compliance_by_injury_type.map((r) => (
                          <TableRow key={r.injury_type}>
                            <TableCell>{r.injury_type}</TableCell>
                            <TableCell className="text-right font-mono">{r.assignments}</TableCell>
                            <TableCell className="text-right font-mono">
                              {r.avg_completion_pct ?? "—"}%
                            </TableCell>
                            <TableCell className="text-right font-mono">{r.completed}</TableCell>
                            <TableCell className="text-right font-mono">{r.overdue}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function KPI({ label, value, tone }: { label: string; value: string | number; tone?: "red" }) {
  const cls = tone === "red" ? "text-destructive" : "text-foreground";
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${cls}`}>{value}</div>
    </div>
  );
}
