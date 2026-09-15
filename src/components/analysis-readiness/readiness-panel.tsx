// Analysis Readiness panel — reports what the tagging actually contains.
//
// Every number here is measured from stored events. Nothing is estimated and
// no missing value is filled in; a gap is shown as a gap.

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { CONFIDENCE_LABEL, type ConfidenceLevel } from "@/lib/metric-confidence";
import { readinessBand } from "@/lib/analysis-readiness";
import type { ReadinessScore } from "@/lib/analysis-readiness";
import { analysisVersionCaption } from "@/lib/analysis-version";

const CONFIDENCE_CLASS: Record<ConfidenceLevel, string> = {
  high: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
  medium: "border-amber-500/40 bg-amber-500/10 text-amber-400",
  low: "border-destructive/40 bg-destructive/10 text-destructive",
};

const BAND_LABEL = {
  ready: "Ready for analysis",
  usable: "Usable with care",
  incomplete: "Incomplete tagging",
} as const;

export function ConfidenceBadge({
  level,
  reason,
  className,
}: {
  level: ConfidenceLevel;
  reason?: string;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={`${CONFIDENCE_CLASS[level]} ${className ?? ""}`}
      title={reason}
    >
      {CONFIDENCE_LABEL[level]}
    </Badge>
  );
}

export function ReadinessPanel({
  score,
  title = "Analysis Readiness",
  description,
}: {
  score: ReadinessScore;
  title?: string;
  description?: string;
}) {
  const band = readinessBand(score.overallPct);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
        <div className="min-w-0">
          <CardTitle className="font-display text-base">{title}</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            {description ??
              "Measured from the tagged data as it is stored. Missing values are reported, never filled in."}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="font-mono text-2xl font-semibold">
            {score.overallPct == null ? "n/a" : `${Math.round(score.overallPct)}%`}
          </span>
          <ConfidenceBadge level={score.confidence} />
          <Badge variant="secondary">{BAND_LABEL[band]}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {score.dimensions.map((d) => (
            <div key={d.key} className="space-y-1.5 rounded-md border bg-card/60 p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-xs font-medium">{d.label}</span>
                <span className="font-mono text-sm">
                  {d.expected === 0 || d.pct == null ? "n/a" : `${Math.round(d.pct)}%`}
                </span>
              </div>
              <Progress value={d.pct ?? 0} className="h-1.5" />
              <p className="text-[11px] text-muted-foreground" title={d.reason}>
                {d.expected === 0
                  ? "No events require this yet."
                  : `${d.present} of ${d.expected} events · ${CONFIDENCE_LABEL[d.confidence]} confidence`}
              </p>
            </div>
          ))}
        </div>

        {score.gaps.length > 0 && (
          <div className="rounded-md border border-dashed bg-muted/30 p-3">
            <div className="text-xs font-semibold">What is missing</div>
            <ul className="mt-1.5 space-y-1 text-xs text-muted-foreground">
              {score.gaps.map((g) => (
                <li key={g}>· {g}</li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-[11px] text-muted-foreground">
          {score.events} events across {score.matches} match{score.matches === 1 ? "" : "es"} ·{" "}
          {analysisVersionCaption()}
        </p>
      </CardContent>
    </Card>
  );
}
