// AI Tactical Match Report — presentation layer.
//
// Builds the MatchAnalysisSummary from the completed workspace (never
// recalculates), sends it to the generateTacticalReport server function,
// and renders the returned 8-section professional report.

import { useMemo, useState } from "react";
import {
  Sparkles,
  RefreshCw,
  Map as MapIcon,
  AlertTriangle,
  Loader2,
  ListChecks,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import {
  buildMatchAnalysisSummary,
  type SummaryMatchInfo,
} from "@/lib/tactical-report/summary";
import {
  tacticalMapLabel,
  type TacticalReport,
  type TacticalReportSection,
} from "@/lib/tactical-report/report-types";
import { generateTacticalReport } from "@/lib/tactical-report.functions";

export interface TacticalReportViewProps {
  workspace: AnalysisWorkspace;
  match: SummaryMatchInfo;
  /** player id → display name, used for the best/weakest player ranking. */
  playerNames: ReadonlyMap<string, string>;
  className?: string;
}

type Status = "idle" | "loading" | "done" | "error";

const LOADING_HINTS = [
  "Reading team identity and profiles…",
  "Structuring match themes…",
  "Analysing attacking and defensive phases…",
  "Writing coaching recommendations…",
];

export function TacticalReportView({
  workspace,
  match,
  playerNames,
  className,
}: TacticalReportViewProps) {
  const [status, setStatus] = useState<Status>("idle");
  const [report, setReport] = useState<TacticalReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hintIdx, setHintIdx] = useState(0);

  const summary = useMemo(
    () => buildMatchAnalysisSummary(workspace, match, playerNames),
    [workspace, match, playerNames],
  );

  const hasData = (workspace.analytics?.metrics.length ?? 0) > 0;

  async function generate() {
    setStatus("loading");
    setError(null);
    setHintIdx(0);
    const interval = window.setInterval(
      () => setHintIdx((i) => (i + 1) % LOADING_HINTS.length),
      2200,
    );
    try {
      const out = await generateTacticalReport({
        data: { matchId: workspace.match.matchId ?? workspace.id, summary },
      });
      setReport(out);
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStatus("error");
    } finally {
      window.clearInterval(interval);
    }
  }

  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border border-border/70 bg-card shadow-sm",
        className,
      )}
    >
      {/* Header */}
      <header className="flex flex-wrap items-center gap-3 border-b border-border/60 bg-muted/30 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
          <Sparkles className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            AI Tactical Match Report
          </h2>
          <p className="text-xs text-muted-foreground">
            {report
              ? `${report.title} · Generated ${new Date(report.generatedAt).toLocaleString()}`
              : "A professional 8-section tactical report generated from the analysis workspace."}
          </p>
        </div>
        {status !== "loading" && (
          <Button
            size="sm"
            onClick={generate}
            disabled={!hasData}
            variant={report ? "outline" : "default"}
            className="gap-1.5"
          >
            {report ? <RefreshCw className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
            {report ? "Regenerate" : "Generate report"}
          </Button>
        )}
      </header>

      {/* Body */}
      {status === "idle" && !report && (
        <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
          <p className="max-w-xl text-sm text-muted-foreground">
            The report reads the completed analysis workspace — team identity, build-up,
            progression, attacking, defensive and transition metrics, patterns and coach insights —
            and writes a concise 2–3 page tactical report. No metric is recalculated.
          </p>
          {!hasData && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-500">
              <AlertTriangle className="h-3.5 w-3.5" /> No analytics available on the workspace
              yet.
            </p>
          )}
        </div>
      )}

      {status === "loading" && (
        <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm font-medium text-foreground">Generating tactical report…</p>
          <p className="text-xs text-muted-foreground">{LOADING_HINTS[hintIdx]}</p>
        </div>
      )}

      {status === "error" && (
        <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <p className="flex items-center gap-1.5 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4" /> {error}
          </p>
          <Button size="sm" variant="outline" onClick={generate} className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" /> Try again
          </Button>
        </div>
      )}

      {report && (
        <div className="flex flex-col">
          {report.sections.map((section, idx) => (
            <ReportSectionBlock
              key={section.id}
              section={section}
              index={idx}
              last={idx === report.sections.length - 1}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function ReportSectionBlock({
  section,
  index,
  last,
}: {
  section: TacticalReportSection;
  index: number;
  last: boolean;
}) {
  const empty =
    section.paragraphs.length === 0 && section.bullets.length === 0;

  return (
    <article className="px-5 py-5 sm:px-6">
      <div className="flex items-baseline gap-3">
        <span className="font-mono text-xs font-semibold text-primary/80">
          {String(index + 1).padStart(2, "0")}
        </span>
        <h3 className="text-sm font-semibold uppercase tracking-wide text-foreground">
          {section.title}
        </h3>
      </div>

      <div className="mt-3 space-y-2.5 pl-0 sm:pl-9">
        {empty ? (
          <p className="text-sm italic text-muted-foreground">
            Not enough data for this section.
          </p>
        ) : (
          <>
            {section.paragraphs.map((p, i) => (
              <p key={i} className="text-sm leading-relaxed text-foreground/90">
                {p}
              </p>
            ))}
            {section.bullets.length > 0 && (
              <ul
                className={cn(
                  "space-y-1.5 text-sm text-foreground/90",
                  section.id === "recommendations" ? "list-none" : "list-disc pl-5",
                )}
              >
                {section.bullets.map((b, i) =>
                  section.id === "recommendations" ? (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-[10px] font-semibold text-primary">
                        {i + 1}
                      </span>
                      <span className="leading-relaxed">{b}</span>
                    </li>
                  ) : (
                    <li key={i} className="leading-relaxed marker:text-primary/70">
                      {b}
                    </li>
                  ),
                )}
              </ul>
            )}
          </>
        )}

        {section.visualizations.length > 0 && (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {section.visualizations.map((v, i) => (
              <div
                key={`${v.mapId}-${i}`}
                className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <MapIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="text-xs font-semibold text-foreground">
                    {tacticalMapLabel(v.mapId)}
                  </span>
                  <Badge variant="outline" className="ml-auto px-1.5 py-0 text-[10px]">
                    <ListChecks className="mr-1 h-2.5 w-2.5" />
                    Visualization
                  </Badge>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {v.explanation}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {!last && <Separator className="mt-5 opacity-60" />}
    </article>
  );
}
