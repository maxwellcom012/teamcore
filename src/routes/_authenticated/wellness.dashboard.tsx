import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, HeartPulse, Users } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { getTeamWellnessDashboard } from "@/lib/wellness.functions";
import { BandBadge, ScoreBadge } from "@/components/wellness/score-badge";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/wellness/dashboard")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "wellness",
      permission: ["wellness.view", "wellness.manage"],
    }),
  component: WellnessDashboardPage,
});

function WellnessDashboardPage() {
  const { me, hasAnyPermission } = usePermissions();
  const canView = hasAnyPermission(["wellness.view", "wellness.manage"]);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.wellness.dashboard(date),
    queryFn: () => getTeamWellnessDashboard({ data: { date } }),
    enabled: !!me && canView,
  });

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Performance" title="Team wellness" />
        <EmptyState
          icon={HeartPulse}
          title="Not available"
          description="You need wellness.view to see the team dashboard."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Performance"
        title="Team wellness"
        description="Daily team overview, red flags, and missing submissions."
      />
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="date" className="text-xs">Date</Label>
          <Input id="date" type="date" className="w-40" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>

      {isLoading ? (
        <LoadingRows rows={6} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : !data ? null : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Metric label="Players" value={data.totals.players} />
            <Metric label="Submitted" value={data.totals.submitted} />
            <Metric label="Missing" value={data.totals.missing} tone="warn" />
            <Metric label="Avg score" value={data.totals.avg_score ?? "—"} />
            <Metric label="Green" value={data.totals.green} tone="ok" />
            <Metric label="Amber" value={data.totals.amber} tone="warn" />
            <Metric label="Red" value={data.totals.red} tone="danger" />
          </div>

          {data.totals.red > 0 && (
            <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-700">
              <AlertCircle className="h-4 w-4" />
              {data.totals.red} player{data.totals.red === 1 ? "" : "s"} in the red band today.
            </div>
          )}

          {data.rows.length === 0 ? (
            <EmptyState icon={Users} title="No players" description="Add active players to see wellness data." />
          ) : (
            <div className="rounded-lg border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Player</TableHead>
                    <TableHead>Position</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Band</TableHead>
                    <TableHead className="text-right"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.map((r) => (
                    <TableRow key={r.player_id}>
                      <TableCell className="text-sm text-muted-foreground">
                        {r.jersey_number ?? "—"}
                      </TableCell>
                      <TableCell className="font-medium">{r.full_name}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {r.primary_position ?? "—"}
                      </TableCell>
                      <TableCell>
                        {r.submitted ? (
                          <span className="text-emerald-600 text-sm">Submitted</span>
                        ) : (
                          <span className="text-amber-600 text-sm">Missing</span>
                        )}
                      </TableCell>
                      <TableCell><ScoreBadge score={r.score} thresholds={data.thresholds} /></TableCell>
                      <TableCell><BandBadge band={r.band} /></TableCell>
                      <TableCell className="text-right">
                        <Link
                          to="/players/$id"
                          params={{ id: r.player_id }}
                          className="text-sm text-primary hover:underline"
                        >
                          Open
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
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
      <div className={`mt-1 text-xl font-semibold ${cls}`}>{value}</div>
    </div>
  );
}
