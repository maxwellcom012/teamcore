import { createFileRoute, Link } from "@tanstack/react-router";
import { chartTooltipProps } from "@/components/common/chart-tooltip";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarCheck, Download } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { AttendanceTabs } from "@/components/layout/attendance-tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { getTeamAttendanceDashboard } from "@/lib/analytics.functions";
import { exportAttendanceReport } from "@/lib/attendance.functions";
import { usePermissions } from "@/hooks/use-permissions";
import { downloadXlsx } from "@/lib/xlsx-export";

export const Route = createFileRoute("/_authenticated/attendance/dashboard")({
  head: () => ({
    meta: [
      { title: "Attendance Dashboard — SHABANA FC" },
      { name: "description", content: "Review team attendance trends, absences and player availability." },
      { property: "og:title", content: "Attendance Dashboard — SHABANA FC" },
      { property: "og:description", content: "Review team attendance trends, absences and player availability." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AttendanceDashboardPage,
});

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}
function isoDaysAgo(n: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

function AttendanceDashboardPage() {
  const { hasAnyPermission } = usePermissions();
  const canExport = hasAnyPermission(["attendance.manage", "attendance.export"]);

  const q = useQuery({
    queryKey: qk.attendance.dashboard(),
    queryFn: () => getTeamAttendanceDashboard(),
  });

  const [fromDate, setFromDate] = useState(isoDaysAgo(30));
  const [toDate, setToDate] = useState(todayIso());
  const [exporting, setExporting] = useState(false);

  async function handleExport() {
    try {
      setExporting(true);
      const report = await exportAttendanceReport({ data: { fromDate, toDate } });
      if (report.sessions.length === 0) {
        toast.info("No sessions found in the selected range.");
        return;
      }

      const STATUS_CODE: Record<string, string> = {
        present: "P",
        absent: "A",
        late: "L",
        excused: "E",
        injured: "I",
      };

      // ---- Per-player aggregate ----
      type PlayerAgg = {
        player: string;
        jersey: number | null;
        position: string | null;
        present: number;
        absent: number;
        late: number;
        excused: number;
        injured: number;
        total: number;
        absentDates: string[];
        lateDates: string[];
        excusedDates: string[];
        injuredDates: string[];
      };
      const perPlayer = new Map<string, PlayerAgg>();
      for (const r of report.records) {
        const key = r.player_id;
        const cur = perPlayer.get(key) ?? {
          player: r.player_name,
          jersey: r.jersey_number,
          position: r.position,
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
          injured: 0,
          total: 0,
          absentDates: [],
          lateDates: [],
          excusedDates: [],
          injuredDates: [],
        };
        cur[r.status] += 1;
        cur.total += 1;
        if (r.status === "absent") cur.absentDates.push(r.session_date);
        if (r.status === "late") cur.lateDates.push(r.session_date);
        if (r.status === "excused") cur.excusedDates.push(r.session_date);
        if (r.status === "injured") cur.injuredDates.push(r.session_date);
        perPlayer.set(key, cur);
      }
      const players = Array.from(perPlayer.values()).sort((a, b) =>
        a.player.localeCompare(b.player),
      );

      // ---- Sheet 1: Summary ----
      const summaryRows = players.map((r) => ({
        Player: r.player,
        Jersey: r.jersey ?? "",
        Position: r.position ?? "",
        "Sessions Held": r.total,
        Present: r.present,
        Absent: r.absent,
        Late: r.late,
        Excused: r.excused,
        Injured: r.injured,
        "Attendance %": r.total > 0 ? +(((r.present + r.late) / r.total) * 100).toFixed(1) : 0,
        "Absence Rate %": r.total > 0 ? +((r.absent / r.total) * 100).toFixed(1) : 0,
      }));

      // ---- Sheet 2: Absences & Late by date (long list per player) ----
      const absencesRows: Array<Record<string, unknown>> = [];
      for (const p of players) {
        if (
          p.absentDates.length === 0 &&
          p.lateDates.length === 0 &&
          p.excusedDates.length === 0 &&
          p.injuredDates.length === 0
        )
          continue;
        absencesRows.push({
          Player: p.player,
          Jersey: p.jersey ?? "",
          Position: p.position ?? "",
          "Absent (count)": p.absent,
          "Absent dates": p.absentDates.sort().join(", "),
          "Late (count)": p.late,
          "Late dates": p.lateDates.sort().join(", "),
          "Excused (count)": p.excused,
          "Excused dates": p.excusedDates.sort().join(", "),
          "Injured (count)": p.injured,
          "Injured dates": p.injuredDates.sort().join(", "),
        });
      }

      // ---- Sheet 3: Attendance Matrix (players × session dates) ----
      const sortedSessions = [...report.sessions].sort((a, b) =>
        a.date < b.date ? -1 : a.date > b.date ? 1 : a.title.localeCompare(b.title),
      );
      // Build lookup: player_id -> session_id -> status
      const grid = new Map<string, Map<string, string>>();
      for (const r of report.records) {
        let m = grid.get(r.player_id);
        if (!m) {
          m = new Map();
          grid.set(r.player_id, m);
        }
        m.set(r.session_id, STATUS_CODE[r.status] ?? r.status);
      }
      const playerIdByName = new Map<string, string>();
      for (const r of report.records)
        playerIdByName.set(r.player_name + "\u0000" + (r.jersey_number ?? ""), r.player_id);

      const matrixRows: Array<Record<string, unknown>> = [];
      for (const p of players) {
        const pid = playerIdByName.get(p.player + "\u0000" + (p.jersey ?? "")) ?? "";
        const row: Record<string, unknown> = {
          Player: p.player,
          Jersey: p.jersey ?? "",
          Position: p.position ?? "",
        };
        for (const s of sortedSessions) {
          const col = `${s.date} · ${s.title}`;
          row[col] = grid.get(pid)?.get(s.id) ?? "";
        }
        row["Present"] = p.present;
        row["Absent"] = p.absent;
        row["Late"] = p.late;
        row["Attendance %"] =
          p.total > 0 ? +(((p.present + p.late) / p.total) * 100).toFixed(1) : 0;
        matrixRows.push(row);
      }
      const matrixColWidths = [24, 8, 14, ...sortedSessions.map(() => 22), 8, 8, 8, 12];

      // ---- Sheet 4: Player Timeline (long form, sorted by player+date) ----
      const timelineRows = [...report.records]
        .sort((a, b) => {
          const n = a.player_name.localeCompare(b.player_name);
          if (n !== 0) return n;
          return a.session_date < b.session_date ? -1 : 1;
        })
        .map((r) => ({
          Player: r.player_name,
          Jersey: r.jersey_number ?? "",
          Position: r.position ?? "",
          Date: r.session_date,
          Session: r.session_title,
          Type: r.session_type,
          Status: r.status.charAt(0).toUpperCase() + r.status.slice(1),
          Notes: r.notes ?? "",
        }));

      // ---- Sheet 5+: Per-status detailed lists ----
      const filterByStatus = (status: string) =>
        report.records
          .filter((r) => r.status === status)
          .sort((a, b) => (a.session_date < b.session_date ? -1 : 1))
          .map((r) => ({
            Date: r.session_date,
            Player: r.player_name,
            Jersey: r.jersey_number ?? "",
            Position: r.position ?? "",
            Session: r.session_title,
            Type: r.session_type,
            Notes: r.notes ?? "",
          }));

      // ---- Sessions overview ----
      const sessionsSheet = sortedSessions.map((s) => ({
        Date: s.date,
        Title: s.title,
        Type: s.type,
        Present: s.present,
        Absent: s.absent,
        Late: s.late,
        Excused: s.excused,
        Injured: s.injured,
        Total: s.total,
        "Attendance %": s.total > 0 ? +(((s.present + s.late) / s.total) * 100).toFixed(1) : 0,
      }));

      // ---- Report info / legend ----
      const infoRows = [
        { Field: "Report", Value: "Team Attendance Report" },
        { Field: "From", Value: report.from_date },
        { Field: "To", Value: report.to_date },
        {
          Field: "Generated at",
          Value: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
        },
        { Field: "Players", Value: players.length },
        { Field: "Sessions", Value: sortedSessions.length },
        { Field: "", Value: "" },
        { Field: "Legend — Matrix codes", Value: "" },
        { Field: "P", Value: "Present" },
        { Field: "A", Value: "Absent" },
        { Field: "L", Value: "Late" },
        { Field: "E", Value: "Excused" },
        { Field: "I", Value: "Injured" },
        { Field: "(blank)", Value: "No record for that session" },
        { Field: "", Value: "" },
        { Field: "Attendance %", Value: "(Present + Late) / Sessions Held" },
        { Field: "Absence Rate %", Value: "Absent / Sessions Held" },
      ];

      downloadXlsx(`attendance-report_${fromDate}_to_${toDate}`, [
        { name: "Report Info", rows: infoRows, colWidths: [24, 60] },
        {
          name: "Summary",
          rows: summaryRows,
          colWidths: [24, 8, 14, 12, 10, 10, 8, 10, 10, 14, 16],
        },
        {
          name: "Absences & Late",
          rows: absencesRows.length
            ? absencesRows
            : [{ Info: "No absences, late, excused, or injured records in this range." }],
          colWidths: [24, 8, 14, 12, 60, 10, 60, 12, 60, 12, 60],
        },
        { name: "Matrix", rows: matrixRows, colWidths: matrixColWidths },
        { name: "Timeline", rows: timelineRows, colWidths: [24, 8, 14, 12, 24, 10, 10, 40] },
        { name: "Sessions", rows: sessionsSheet, colWidths: [12, 30, 10, 8, 8, 8, 8, 8, 8, 14] },
        { name: "Absent", rows: filterByStatus("absent"), colWidths: [12, 24, 8, 14, 24, 10, 30] },
        { name: "Late", rows: filterByStatus("late"), colWidths: [12, 24, 8, 14, 24, 10, 30] },
        {
          name: "Excused",
          rows: filterByStatus("excused"),
          colWidths: [12, 24, 8, 14, 24, 10, 30],
        },
        {
          name: "Injured",
          rows: filterByStatus("injured"),
          colWidths: [12, 24, 8, 14, 24, 10, 30],
        },
        {
          name: "Present",
          rows: filterByStatus("present"),
          colWidths: [12, 24, 8, 14, 24, 10, 30],
        },
      ]);
      toast.success("Excel report downloaded");
    } catch (err) {
      toast.error((err as Error).message || "Export failed");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Attendance"
        title="Team Attendance Dashboard"
        description={q.data ? `Window: ${q.data.from_date} → ${q.data.to_date}` : "Loading…"}
      />
      <AttendanceTabs />

      {canExport && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Export detailed report</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
              <div className="min-w-0">
                <Label htmlFor="from-date" className="text-xs">
                  From
                </Label>
                <Input
                  id="from-date"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full sm:w-40"
                />
              </div>
              <div className="min-w-0">
                <Label htmlFor="to-date" className="text-xs">
                  To
                </Label>
                <Input
                  id="to-date"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full sm:w-40"
                />
              </div>
              <Button className="col-span-2 w-full sm:w-auto" size="sm" onClick={handleExport} disabled={exporting}>
                <Download className="mr-1.5 h-4 w-4" />
                {exporting ? "Preparing…" : "Export Excel"}
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Workbook includes: Report Info & legend, per-player Summary, Absences & Late (with the
              exact dates), a full Matrix (players × session dates), long-form Timeline, Sessions
              overview, and per-status detail sheets.
            </p>
          </CardContent>
        </Card>
      )}

      {q.isLoading ? (
        <LoadingRows rows={6} />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : !q.data ? null : q.data.totals.records === 0 ? (
        <Card>
          <CardContent className="py-8">
            <EmptyState
              icon={CalendarCheck}
              title="No attendance recorded yet"
              description="Create a session and mark attendance to see dashboard metrics."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <KPI label="Attendance %" value={q.data.totals.attendance_pct?.toFixed(1) ?? "—"} />
            <KPI
              label="Absence %"
              value={q.data.totals.absence_pct?.toFixed(1) ?? "—"}
              tone="red"
            />
            <KPI label="Late %" value={q.data.totals.late_pct?.toFixed(1) ?? "—"} tone="amber" />
            <KPI label="Records" value={q.data.totals.records.toLocaleString()} />
            <KPI label="Absent (total)" value={q.data.totals.absent.toLocaleString()} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Weekly attendance trend</CardTitle>
            </CardHeader>
            <CardContent>
              {q.data.weekly_trend.length === 0 ? (
                <EmptyState
                  icon={CalendarCheck}
                  title="No trend data"
                  description="Not enough sessions to render a trend."
                />
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={q.data.weekly_trend}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip {...chartTooltipProps} />
                    <Bar dataKey="present" stackId="a" fill="hsl(var(--primary))" />
                    <Bar dataKey="late" stackId="a" fill="#f59e0b" />
                    <Bar dataKey="absent" stackId="a" fill="hsl(var(--destructive))" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Top absentees</CardTitle>
              </CardHeader>
              <CardContent>
                {q.data.top_absentees.length === 0 ? (
                  <EmptyState
                    icon={CalendarCheck}
                    title="No absences"
                    description="Nobody has been marked absent in this window."
                  />
                ) : (
                  <Table className="min-w-[340px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Player</TableHead>
                        <TableHead className="text-right">Absent</TableHead>
                        <TableHead className="text-right">Late</TableHead>
                        <TableHead className="text-right">Attend %</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {q.data.top_absentees.map((r) => (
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
                            {r.primary_position && (
                              <span className="ml-2 text-xs text-muted-foreground">
                                {r.primary_position}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono">{r.absent}</TableCell>
                          <TableCell className="text-right font-mono">{r.late}</TableCell>
                          <TableCell className="text-right font-mono">
                            {r.attendance_pct !== null ? r.attendance_pct.toFixed(1) : "—"}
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
                <CardTitle className="text-sm">Consecutive absences</CardTitle>
              </CardHeader>
              <CardContent>
                {q.data.consecutive_absences.length === 0 ? (
                  <EmptyState
                    icon={CalendarCheck}
                    title="No streaks"
                    description="No player has 2+ consecutive absences."
                  />
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {q.data.consecutive_absences.map((r) => (
                      <li
                        key={r.player_id}
                        className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2 text-sm"
                      >
                        <div>
                          <Link
                            to="/players/$id"
                            params={{ id: r.player_id }}
                            className="font-medium hover:underline"
                          >
                            {r.jersey_number != null ? `#${r.jersey_number} ` : ""}
                            {r.player_name}
                          </Link>
                          <div className="text-xs text-muted-foreground">Since {r.since}</div>
                        </div>
                        <Badge variant="destructive">{r.streak} in a row</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">By position</CardTitle>
            </CardHeader>
            <CardContent>
              {q.data.by_position.length === 0 ? (
                <EmptyState
                  icon={CalendarCheck}
                  title="No positional data"
                  description="Assign primary positions to see this breakdown."
                />
              ) : (
                <Table className="min-w-[380px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Position</TableHead>
                      <TableHead className="text-right">Present</TableHead>
                      <TableHead className="text-right">Late</TableHead>
                      <TableHead className="text-right">Absent</TableHead>
                      <TableHead className="text-right">Attend %</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {q.data.by_position.map((r) => (
                      <TableRow key={r.position}>
                        <TableCell className="capitalize">{r.position}</TableCell>
                        <TableCell className="text-right font-mono">{r.present}</TableCell>
                        <TableCell className="text-right font-mono">{r.late}</TableCell>
                        <TableCell className="text-right font-mono">{r.absent}</TableCell>
                        <TableCell className="text-right font-mono">
                          {r.attendance_pct !== null ? r.attendance_pct.toFixed(1) : "—"}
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
              <CardTitle className="text-sm">Player ranking</CardTitle>
            </CardHeader>
            <CardContent>
              <Table className="min-w-[440px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Player</TableHead>
                    <TableHead className="text-right">Present</TableHead>
                    <TableHead className="text-right">Late</TableHead>
                    <TableHead className="text-right">Absent</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Attend %</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {q.data.ranking.map((r) => (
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
                      <TableCell className="text-right font-mono">{r.present}</TableCell>
                      <TableCell className="text-right font-mono">{r.late}</TableCell>
                      <TableCell className="text-right font-mono">{r.absent}</TableCell>
                      <TableCell className="text-right font-mono">{r.total}</TableCell>
                      <TableCell className="text-right font-mono">
                        {r.attendance_pct !== null ? r.attendance_pct.toFixed(1) : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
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
