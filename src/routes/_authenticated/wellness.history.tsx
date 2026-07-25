import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LineChart as LineChartIcon } from "lucide-react";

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
import { getMyWellnessHistory } from "@/lib/wellness.functions";
import { BandBadge, ScoreBadge, scoreBand } from "@/components/wellness/score-badge";
import { AnswerBreakdown } from "@/components/wellness/answer-breakdown";

export const Route = createFileRoute("/_authenticated/wellness/history")({
  component: WellnessHistoryPage,
});

function WellnessHistoryPage() {
  const { me, player } = usePermissions();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const filters = useMemo(
    () => ({
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      limit: 90,
    }),
    [fromDate, toDate],
  );

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [...qk.wellness.myHistory(90), filters],
    queryFn: () => getMyWellnessHistory({ data: filters }),
    enabled: !!me && !!player,
  });

  if (me && !player) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Performance" title="My wellness history" />
        <EmptyState
          icon={LineChartIcon}
          title="Not a player"
          description="Only linked player accounts can view personal wellness history."
        />
      </div>
    );
  }

  const rows = data ?? [];
  const avg =
    rows.length > 0
      ? Math.round(
          (rows.reduce((s, r) => s + (r.score ?? 0), 0) /
            rows.filter((r) => r.score !== null).length) *
            100,
        ) / 100
      : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Performance"
        title="My wellness history"
        description="Your recent submissions and trends."
      />
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="from" className="text-xs">
            From
          </Label>
          <Input
            id="from"
            type="date"
            className="w-40"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="to" className="text-xs">
            To
          </Label>
          <Input
            id="to"
            type="date"
            className="w-40"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </div>
        {avg !== null && (
          <div className="ml-auto rounded-lg border border-border bg-card px-4 py-2 text-sm">
            <span className="text-muted-foreground">Avg score</span>{" "}
            <span className="font-semibold">{avg}</span>
          </div>
        )}
      </div>

      {isLoading ? (
        <LoadingRows rows={6} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={LineChartIcon}
          title="No submissions yet"
          description="Your wellness submissions will appear here."
        />
      ) : (
        <div className="rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Answer breakdown</TableHead>
                <TableHead>Score</TableHead>
                <TableHead>Band</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap font-medium">
                    {r.submission_date}
                  </TableCell>
                  <TableCell>
                    <AnswerBreakdown answers={r.answers} />
                  </TableCell>
                  <TableCell>
                    <ScoreBadge score={r.score} />
                  </TableCell>
                  <TableCell>
                    <BandBadge band={scoreBand(r.score)} />
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{r.notes ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
