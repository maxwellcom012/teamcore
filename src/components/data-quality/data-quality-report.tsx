// Data Quality Report — presentation only. Every value comes from the audit
// engine, which reads the persisted dataset without changing it.

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  Video,
} from "lucide-react";

import { getDataQualityDataset } from "@/lib/data-quality.functions";
import { buildDataQualityAudit, type CoverageRow, type QualityStatus } from "@/lib/data-quality";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const STATUS_LABEL: Record<QualityStatus, string> = {
  reliable: "Reliable",
  needs_attention: "Needs attention",
  critical: "Critical",
};

function StatusBadge({ status }: { status: QualityStatus }) {
  return (
    <Badge
      variant={
        status === "reliable" ? "secondary" : status === "critical" ? "destructive" : "outline"
      }
    >
      {STATUS_LABEL[status]}
    </Badge>
  );
}

const share = (v: number | null) => (v == null ? "—" : `${v.toFixed(0)}%`);

function CoverageTable({ rows, firstLabel }: { rows: CoverageRow[]; firstLabel: string }) {
  if (rows.length === 0)
    return <p className="text-sm text-muted-foreground">Nothing tagged yet.</p>;
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{firstLabel}</TableHead>
            <TableHead className="text-right">Events</TableHead>
            <TableHead className="text-right">Location</TableHead>
            <TableHead className="text-right">Result</TableHead>
            <TableHead className="text-right">Video</TableHead>
            <TableHead className="text-right">Player</TableHead>
            <TableHead className="text-right">Period</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.key}>
              <TableCell className="font-medium">{r.label}</TableCell>
              <TableCell className="text-right">{r.total}</TableCell>
              <TableCell className="text-right">{share(r.locationPct)}</TableCell>
              <TableCell className="text-right">{share(r.outcomePct)}</TableCell>
              <TableCell className="text-right">{share(r.videoPct)}</TableCell>
              <TableCell className="text-right">{share(r.playerPct)}</TableCell>
              <TableCell className="text-right">{share(r.periodPct)}</TableCell>
              <TableCell>
                <StatusBadge status={r.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const PRIORITY_STYLE: Record<string, string> = {
  critical: "destructive",
  high: "destructive",
  medium: "outline",
  low: "secondary",
};

export function DataQualityReport() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["data-quality", "audit"],
    queryFn: () => getDataQualityDataset(),
    staleTime: 60_000,
  });

  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (error)
    return (
      <p className="text-sm text-destructive">
        The audit could not be loaded: {(error as Error).message}
      </p>
    );
  if (!data) return null;

  const audit = buildDataQualityAudit(data);
  const { dataset, completeness, video, shots, ordering } = audit;
  const topFindings = audit.findings.slice(0, 5);

  return (
    <div className="flex flex-col gap-6">
      {/* 10 — Executive summary */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <CardTitle className="text-base">Audit summary</CardTitle>
          <StatusBadge status={audit.reliability} />
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-2xl font-semibold">{dataset.matches}</p>
            <p className="text-sm text-muted-foreground">
              matches ({dataset.matchesWithEvents} with tagged events)
            </p>
          </div>
          <div>
            <p className="text-2xl font-semibold">{dataset.events.toLocaleString()}</p>
            <p className="text-sm text-muted-foreground">tagged events read from the database</p>
          </div>
          <div>
            <p className="text-2xl font-semibold">{share(video.coveragePct)}</p>
            <p className="text-sm text-muted-foreground">of events can be opened as video</p>
          </div>
          {topFindings.length > 0 && (
            <div className="sm:col-span-3">
              <p className="mb-2 text-sm font-medium">
                Top {topFindings.length} problems affecting the analysis
              </p>
              <ol className="space-y-2 text-sm">
                {topFindings.map((f, i) => (
                  <li key={f.id} className="flex gap-2">
                    <span className="text-muted-foreground">{i + 1}.</span>
                    <span>
                      <span className="font-medium">{f.title}</span>{" "}
                      <Badge
                        variant={
                          (PRIORITY_STYLE[f.priority] as "destructive" | "outline" | "secondary") ??
                          "outline"
                        }
                        className="align-middle text-[10px] uppercase"
                      >
                        {f.priority}
                      </Badge>
                      <span className="block text-muted-foreground">{f.impact}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Trust guidance */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base">Can be trusted</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm text-muted-foreground">
              {audit.trusted.length === 0 && <li>Nothing measurable yet.</li>}
              {audit.trusted.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base">Not for coaching conclusions yet</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm text-muted-foreground">
              {audit.notTrusted.length === 0 && <li>No blocking gaps found.</li>}
              {audit.notTrusted.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center gap-2">
            <Info className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base">Tagging priorities</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm text-muted-foreground">
              {audit.taggingPriorities.length === 0 && <li>Current tagging is complete.</li>}
              {audit.taggingPriorities.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* 1 — Completeness */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Event completeness</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["No player", completeness.missingPlayer],
            ["No period", completeness.missingPeriod],
            ["No location", completeness.missingLocation],
            ["No result", completeness.missingOutcome],
            ["No video time", completeness.missingVideo],
            ["Undefined result value", completeness.invalidValues],
          ].map(([label, value]) => (
            <div key={label as string}>
              <p className="text-xl font-semibold">{value as number}</p>
              <p className="text-xs text-muted-foreground">{label as string}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* 5 — Shot data quality */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Shot data quality</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              ["Shot rows tagged", shots.totalShotRows],
              ["Counted attempts", shots.resolvedAttempts],
              ["Goals from those attempts", shots.goalsLinkedToShots],
              ["Duplicate goal rows", shots.duplicateRows],
              ["No result", shots.withoutOutcome],
              ["No location", shots.withoutLocation],
              ["No player", shots.withoutPlayer],
              ["No video time", shots.withoutVideo],
            ].map(([label, value]) => (
              <div key={label as string}>
                <p className="text-xl font-semibold">{value as number}</p>
                <p className="text-xs text-muted-foreground">{label as string}</p>
              </div>
            ))}
          </div>
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            {shots.doubleCountingPrevented ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            A goal is treated as the result of a shot, never an extra shot:{" "}
            {shots.totalShotRows} tagged rows are counted as {shots.resolvedAttempts} attempts
            across every screen.
          </p>
        </CardContent>
      </Card>

      {/* 2 — Video coverage */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <Video className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-base">Video coverage</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            {video.withVideo.toLocaleString()} of {video.total.toLocaleString()} events have a video
            moment ({share(video.coveragePct)}); {video.withoutVideo.toLocaleString()} cannot be
            reviewed as a clip and are shown as video unavailable — no time is ever invented for
            them.
          </p>
          <p>Per-match and per-event-type video shares are in the two tables below.</p>
        </CardContent>
      </Card>

      {/* 2b — Event order quality */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Event order quality</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            Sequence analysis reads events in order. {ordering.withVideo.toLocaleString()} of{" "}
            {ordering.total.toLocaleString()} events carry a video timestamp and{" "}
            {ordering.withClock.toLocaleString()} carry a match clock, giving{" "}
            {ordering.distinctClockSlots.toLocaleString()} distinct time slots.
          </p>
          <p>
            {ordering.eventsInSharedSlots.toLocaleString()} events share a clock value with another
            event ({share(ordering.sharedSlotPct == null ? null : ordering.sharedSlotPct * 100)}). Where the clock cannot separate them, they are
            shown in the order they were tagged and labelled as such — tagging order is never
            presented as match time.
          </p>
          <p>
            Best available ordering signal:{" "}
            <span className="font-medium text-foreground">
              {ordering.signal === "video"
                ? "video timing"
                : ordering.signal === "clock"
                  ? "match clock"
                  : ordering.signal === "clock_coarse"
                    ? "coarse match clock"
                    : "tagging order"}
            </span>
            . Tempo and fast-attack verdicts stay unavailable while the order is only coarse.
          </p>
        </CardContent>
      </Card>

      {/* 6 — Match by match */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Match-by-match quality</CardTitle>
        </CardHeader>
        <CardContent>
          <CoverageTable rows={audit.matchRows} firstLabel="Match" />
        </CardContent>
      </Card>

      {/* 7 — Event type matrix */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Event-type quality matrix</CardTitle>
        </CardHeader>
        <CardContent>
          <CoverageTable rows={audit.typeRows} firstLabel="Event type" />
        </CardContent>
      </Card>

      {/* 3 — Spatial coverage */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pitch coordinate coverage</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event type</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">With start point</TableHead>
                <TableHead className="text-right">With end point</TableHead>
                <TableHead className="text-right">Start %</TableHead>
                <TableHead>Location needed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {audit.spatial.map((s) => (
                <TableRow key={s.eventType}>
                  <TableCell className="font-medium">{s.eventType}</TableCell>
                  <TableCell className="text-right">{s.total}</TableCell>
                  <TableCell className="text-right">{s.withStart}</TableCell>
                  <TableCell className="text-right">{s.withEnd}</TableCell>
                  <TableCell className="text-right">{share(s.startPct)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {s.locationMatters ? "Yes" : "Optional"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* 4 — Outcome coverage */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Result coverage by event family</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Family</TableHead>
                <TableHead className="text-right">Attempts</TableHead>
                <TableHead className="text-right">Successful</TableHead>
                <TableHead className="text-right">Unsuccessful</TableHead>
                <TableHead className="text-right">Neutral / untagged</TableHead>
                <TableHead className="text-right">Completeness</TableHead>
                <TableHead>Reliability</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {audit.outcomes.map((f) => (
                <TableRow key={f.family}>
                  <TableCell className="font-medium">{f.family}</TableCell>
                  <TableCell className="text-right">{f.attempts}</TableCell>
                  <TableCell className="text-right">{f.successful}</TableCell>
                  <TableCell className="text-right">{f.unsuccessful}</TableCell>
                  <TableCell className="text-right">{f.neutralOrUntagged}</TableCell>
                  <TableCell className="text-right">{share(f.completenessPct)}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        f.reliability === "reliable"
                          ? "secondary"
                          : f.reliability === "unreliable"
                            ? "destructive"
                            : "outline"
                      }
                      title={f.reason}
                    >
                      {f.reliability === "unavailable" ? "No data" : f.reliability}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* 8 + 9 — Analytical impact and priority */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Analytical impact and priority</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {audit.findings.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No data-quality problems were found in the current dataset.
            </p>
          )}
          {audit.findings.map((f) => (
            <div key={f.id} className="rounded-md border border-border/60 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    (PRIORITY_STYLE[f.priority] as "destructive" | "outline" | "secondary") ??
                    "outline"
                  }
                  className="text-[10px] uppercase"
                >
                  {f.priority}
                </Badge>
                <p className="font-medium">{f.title}</p>
                <span className="text-sm text-muted-foreground">({f.count} events)</span>
              </div>
              <p className="mt-1 text-sm">{f.impact}</p>
              <p className="text-sm text-muted-foreground">{f.detail}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        This page only reads data. No event was changed, deleted, re-tagged or migrated to produce
        it.
      </p>
    </div>
  );
}
