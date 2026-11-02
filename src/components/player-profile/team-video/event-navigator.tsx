import { useEffect, useRef } from "react";
import { EVENT_CATEGORIES } from "@/lib/matches/event-schema";
import {
  formatClock,
  type CueFilter,
  type NavigatorCue,
} from "@/lib/player-team-match/cues";
import { cn } from "@/lib/utils";

const FILTERS: { key: CueFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "goals", label: "Goals" },
  { key: "shots", label: "Shots" },
  ...EVENT_CATEGORIES.map((c) => ({ key: c.key as CueFilter, label: c.label })),
];

function marker(cue: NavigatorCue) {
  if (cue.isGoal) return "bg-primary ring-2 ring-primary/30";
  if (cue.isShot) return "bg-accent-foreground";
  if (cue.category === "set_pieces") return "bg-secondary-foreground";
  return "bg-muted-foreground/60";
}

export function EventNavigator({
  cues,
  counts,
  filter,
  onFilter,
  selectedKey,
  onSelect,
}: {
  cues: NavigatorCue[];
  counts: Record<string, number>;
  filter: CueFilter;
  onFilter: (f: CueFilter) => void;
  selectedKey?: string;
  onSelect: (cue: NavigatorCue) => void;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!selectedKey) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-key="${CSS.escape(selectedKey)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selectedKey]);

  return (
    <div className="flex min-h-0 min-w-0 flex-col rounded-xl border bg-card text-card-foreground">
      <div className="flex gap-1.5 overflow-x-auto border-b p-2" role="toolbar" aria-label="Event filters">
        {FILTERS.filter((f) => f.key === "all" || (counts[f.key] ?? 0) > 0).map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => onFilter(f.key)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              filter === f.key
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-background text-foreground hover:bg-muted",
            )}
          >
            {f.label}
            <span className="ml-1.5 tabular-nums opacity-70">{counts[f.key] ?? 0}</span>
          </button>
        ))}
      </div>
      {cues.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted-foreground">
          No tagged events for this filter in this video.
        </p>
      ) : (
        <ol
          ref={listRef}
          className="min-h-0 flex-1 overflow-y-auto p-1"
          aria-label="Team events"
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            const i = cues.findIndex((c) => c.key === selectedKey);
            const next = cues[Math.min(cues.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))];
            if (next) onSelect(next);
          }}
        >
          {cues.map((c) => {
            const active = c.key === selectedKey;
            return (
              <li key={c.key} data-key={c.key}>
                <button
                  type="button"
                  aria-current={active ? "true" : undefined}
                  onClick={() => onSelect(c)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                    active ? "bg-primary/15 font-semibold" : "hover:bg-muted",
                  )}
                >
                  <span className="w-12 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                    {formatClock(c.startMs)}
                  </span>
                  <span className={cn("size-2.5 shrink-0 rounded-full", marker(c))} aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{c.label}</span>
                  {c.isGoal && (
                    <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary-foreground">
                      Goal
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
