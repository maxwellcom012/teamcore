// Summary strip for the Sequence Workspace — reads the engine's
// `summarizeSequences` buckets and renders them honestly: complete
// possessions, partial possessions (start not tagged) and headline totals
// are three separate numbers, never silently merged.

import { Badge } from "@/components/ui/badge";
import { ORDER_CONFIDENCE_LABEL, type SequenceSummary } from "@/lib/sequences";
import { SEQUENCE_OUTCOME_LABEL, SEQUENCE_TYPE_LABEL } from "./sequence-labels";

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div
      className="flex min-w-0 items-baseline gap-2 border-l-2 border-l-primary border-y border-r bg-card px-2.5 py-1.5 shadow-card"
      title={hint}
    >
      <div className="font-display text-lg tabular-nums leading-none">{value}</div>
      <div className="truncate text-[9px] font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
    </div>
  );
}

export function SequenceSummaryStrip({ summary }: { summary: SequenceSummary }) {
  const goals = summary.byOutcome["goal"] ?? 0;
  const shots =
    (summary.byOutcome["shot"] ?? 0) +
    (summary.byOutcome["shot_on_target"] ?? 0) +
    goals;

  return (
    <section className="flex flex-col gap-1.5" aria-label="Sequence summary">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-1.5">
        <Stat label="Sequences" value={summary.total} hint="Complete + partial possessions" />
        <Stat
          label="Complete"
          value={summary.complete.total}
          hint="Possession start is tagged and understood"
        />
        <Stat
          label="Partial possessions"
          value={summary.partial.total}
          hint="Real tagged events, but the start of possession was not tagged — reported separately, never re-classified"
        />
        <Stat label="Shots" value={shots} />
        <Stat label="Goals" value={goals} />
        <Stat
          label="With video"
          value={`${summary.withReliableVideo}/${summary.total}`}
          hint="Sequences whose events all carry usable video timing"
        />
      </div>
      <details className="border-t border-border/60 pt-1.5 text-[11px]">
        <summary className="cursor-pointer text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Breakdown
        </summary>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-muted-foreground">Event order:</span>
          {Object.entries(summary.byOrderConfidence)
            .sort((a, b) => b[1] - a[1])
            .map(([c, n]) => (
              <Badge key={c} variant="outline" className="font-normal">
                {ORDER_CONFIDENCE_LABEL[c as keyof typeof ORDER_CONFIDENCE_LABEL] ?? c} · {n}
              </Badge>
            ))}
          <span className="mr-1 ml-2 text-muted-foreground">Type:</span>
          {Object.entries(summary.byType)
            .sort((a, b) => b[1] - a[1])
            .map(([t, n]) => (
              <Badge key={t} variant="secondary" className="font-normal">
                {SEQUENCE_TYPE_LABEL[t as keyof typeof SEQUENCE_TYPE_LABEL] ?? t} · {n}
              </Badge>
            ))}
          <span className="mr-1 ml-2 text-muted-foreground">Outcome:</span>
          {Object.entries(summary.byOutcome)
            .sort((a, b) => b[1] - a[1])
            .map(([o, n]) => (
              <Badge key={o} variant="outline" className="font-normal">
                {SEQUENCE_OUTCOME_LABEL[o as keyof typeof SEQUENCE_OUTCOME_LABEL] ?? o} · {n}
              </Badge>
            ))}
        </div>
        {(summary.byOrderConfidence["tag_order"] ?? 0) > 0 && (
          <p className="mt-1 text-muted-foreground">
            Tag-order sequences are shown as tagged, not as match time.
          </p>
        )}
        {summary.withReliableTiming < summary.total && (
          <p className="mt-1 text-muted-foreground">
            Not enough timing data for tempo-based metrics on{" "}
            {summary.total - summary.withReliableTiming} of {summary.total} sequences — duration is
            shown only where the tagged clock is reliable.
          </p>
        )}
      </details>
    </section>
  );
}
