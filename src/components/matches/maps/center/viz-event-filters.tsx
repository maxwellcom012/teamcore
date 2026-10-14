// Per-visualization event filters (presentation only).
//
// Chips are derived from the events the active map actually has, so a map never
// offers a filter that would produce an empty pitch by construction. Nothing
// here computes metrics or touches stored events — the chosen values are handed
// back to the workspace, which narrows the shared scope exactly once.

import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import { isFailureOutcome, isSuccessOutcome } from "@/lib/matches/outcome-classification";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

export interface VizEventFilter {
  /** "all" | one stored outcome value | "successful" | "unsuccessful" */
  outcome: string;
  /** "all" | one stored event_type */
  eventType: string;
}

export const EMPTY_VIZ_EVENT_FILTER: VizEventFilter = { outcome: "all", eventType: "all" };

// Success/failure is asked of the shared classification layer, so the chips
// separate events exactly the way every metric does.

/** Does one event pass the chips? Pure, used by the workspace and the playlist. */
export function matchesVizEventFilter(e: OverlayEvent, f: VizEventFilter): boolean {
  if (f.eventType !== "all" && e.event_type !== f.eventType) return false;
  if (f.outcome === "all") return true;
  if (f.outcome === "successful") return isSuccessOutcome(e);
  if (f.outcome === "unsuccessful") return isFailureOutcome(e);
  return e.outcome === f.outcome;
}

const outcomeLabel = (v: string) => v.replace(/_/g, " ");

export function VizEventFilters({
  events,
  value,
  onChange,
  className,
}: {
  /** The map's events BEFORE these chips are applied (for the counts). */
  events: readonly OverlayEvent[];
  value: VizEventFilter;
  onChange: (next: VizEventFilter) => void;
  className?: string;
}) {
  const outcomes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of events) counts.set(e.outcome, (counts.get(e.outcome) ?? 0) + 1);
    const success = events.filter((e) => isSuccessOutcome(e)).length;
    const rows: Array<{ key: string; label: string; count: number }> = [
      { key: "all", label: "All", count: events.length },
    ];
    if (success > 0 && success < events.length) {
      rows.push({ key: "successful", label: "Successful", count: success });
      rows.push({ key: "unsuccessful", label: "Unsuccessful", count: events.length - success });
    }
    for (const [k, c] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
      if (k === "successful" || k === "unsuccessful") continue;
      rows.push({ key: k, label: outcomeLabel(k), count: c });
    }
    return rows.length > 1 ? rows : [];
  }, [events]);

  const types = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of events) counts.set(e.event_type, (counts.get(e.event_type) ?? 0) + 1);
    if (counts.size < 2) return [];
    return [
      { key: "all", label: "All types", count: events.length },
      ...[...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([k, c]) => ({ key: k, label: EVENT_DEF_MAP[k]?.label ?? outcomeLabel(k), count: c })),
    ];
  }, [events]);

  if (!outcomes.length && !types.length) return null;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {outcomes.length > 0 && (
        <ChipRow
          label="Outcome"
          rows={outcomes}
          active={value.outcome}
          onPick={(k) => onChange({ ...value, outcome: k })}
        />
      )}
      {types.length > 0 && (
        <ChipRow
          label="Event"
          rows={types}
          active={value.eventType}
          onPick={(k) => onChange({ ...value, eventType: k })}
        />
      )}
    </div>
  );
}

function ChipRow({
  label,
  rows,
  active,
  onPick,
}: {
  label: string;
  rows: Array<{ key: string; label: string; count: number }>;
  active: string;
  onPick: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      {rows.map((r) => (
        <button
          key={r.key}
          type="button"
          onClick={() => onPick(r.key)}
          aria-pressed={active === r.key}
          className={cn(
            "flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-medium capitalize transition-colors",
            active === r.key
              ? "border-primary bg-primary text-primary-foreground"
              : "bg-background text-muted-foreground hover:bg-muted",
          )}
        >
          {r.label}
          <Badge
            variant="outline"
            className={cn(
              "h-4 border-0 px-1.5 text-[10px] font-semibold tabular-nums",
              active === r.key
                ? "bg-primary-foreground text-primary"
                : "bg-foreground/10 text-foreground",
            )}
          >
            {r.count}
          </Badge>
        </button>
      ))}
    </div>
  );
}
