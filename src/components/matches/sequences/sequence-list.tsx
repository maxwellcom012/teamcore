// Sequence list — the workspace's navigation surface. Complete possessions
// are the primary list; partial possessions (start not tagged) render in a
// separate, clearly-labeled collapsible bucket below, never mixed in.

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Video } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ORDER_CONFIDENCE_HELP, ORDER_CONFIDENCE_LABEL, type MatchSequence } from "@/lib/sequences";
import {
  CONFIDENCE_LABEL,
  PERIOD_LABEL,
  SEQUENCE_OUTCOME_LABEL,
  SEQUENCE_TYPE_LABEL,
} from "./sequence-labels";

function clock(minute: number | null, second: number | null): string {
  if (minute == null) return "—";
  return `${minute}:${String(second ?? 0).padStart(2, "0")}`;
}

const THIRD_LABEL: Record<string, string> = {
  defensive: "defensive third",
  middle: "middle third",
  attacking: "final third",
  unknown: "unknown zone",
};

const CONFIDENCE_TONE: Record<string, string> = {
  high: "text-emerald-600 dark:text-emerald-400",
  medium: "text-amber-600 dark:text-amber-400",
  low: "text-orange-600 dark:text-orange-400",
  insufficient_data: "text-muted-foreground",
};

function SequenceRow({
  seq,
  selected,
  onSelect,
}: {
  seq: MatchSequence;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "w-full text-left rounded-md border px-2.5 py-2 transition-colors",
        selected ? "border-primary bg-primary/5" : "hover:bg-muted/60",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium tabular-nums">
          #{seq.index} · {PERIOD_LABEL[seq.period] ?? seq.period} ·{" "}
          {clock(seq.start_time.minute, seq.start_time.second)}
          {" – "}
          {clock(seq.end_time.minute, seq.end_time.second)}
        </span>
        <span className="flex items-center gap-1.5">
          {seq.video.status === "available" && (
            <Video
              className="h-3.5 w-3.5 text-muted-foreground"
              aria-label="Full sequence video available"
            />
          )}
          {seq.video.status === "incomplete" && (
            <Video className="h-3.5 w-3.5 text-amber-500" aria-label="Partial video timing" />
          )}
          <span className={cn("text-[10px] font-medium", CONFIDENCE_TONE[seq.confidence.level])}>
            {CONFIDENCE_LABEL[seq.confidence.level]}
          </span>
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <Badge variant="secondary" className="text-[10px] font-normal">
          {SEQUENCE_TYPE_LABEL[seq.sequence_type]}
        </Badge>
        <Badge variant="outline" className="text-[10px] font-normal">
          {SEQUENCE_OUTCOME_LABEL[seq.outcome]}
        </Badge>
        <span className="text-[10px] text-muted-foreground">
          {seq.event_count} events · {seq.metrics.completedPasses}/{seq.metrics.passes} passes
        </span>
        <span className="text-[10px] text-muted-foreground">
          from {THIRD_LABEL[seq.metrics.startThird ?? "unknown"]}
        </span>
        <span
          className="text-[10px] text-muted-foreground"
          title={ORDER_CONFIDENCE_HELP[seq.order.confidence]}
        >
          {ORDER_CONFIDENCE_LABEL[seq.order.confidence]}
        </span>
      </div>
    </button>
  );
}

export function SequenceList({
  sequences,
  selectedId,
  onSelect,
}: {
  sequences: MatchSequence[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const complete = useMemo(() => sequences.filter((s) => s.startKnown), [sequences]);
  const partial = useMemo(() => sequences.filter((s) => !s.startKnown), [sequences]);
  const [partialOpen, setPartialOpen] = useState(false);

  if (sequences.length === 0) {
    return (
      <div className="flex h-full min-h-[200px] items-center justify-center rounded-lg border border-dashed p-6 text-center">
        <p className="text-sm text-muted-foreground">
          No sequences match the current filters.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-1 overflow-y-auto pr-1">
      {complete.map((s) => (
        <SequenceRow key={s.sequence_id} seq={s} selected={s.sequence_id === selectedId} onSelect={() => onSelect(s.sequence_id)} />
      ))}

      {partial.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            className="flex w-full items-center gap-1.5 rounded-md border border-dashed px-2.5 py-2 text-left text-xs text-muted-foreground hover:bg-muted/50"
            onClick={() => setPartialOpen((v) => !v)}
            aria-expanded={partialOpen}
          >
            {partialOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <span>
              Partial possessions ({partial.length}) — start of possession was not tagged. Kept and
              reported separately; never treated as a known start.
            </span>
          </button>
          {partialOpen && (
            <div className="mt-1 flex flex-col gap-1">
              {partial.map((s) => (
                <SequenceRow
                  key={s.sequence_id}
                  seq={s}
                  selected={s.sequence_id === selectedId}
                  onSelect={() => onSelect(s.sequence_id)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
