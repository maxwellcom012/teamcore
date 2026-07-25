// Phase 10D — Developer Debug Panel

import { cn } from "@/lib/utils";
import type { StageTimingSummary } from "@/lib/workspace/debug/pipeline-summary";

export interface StageTimelineProps {
  stages: StageTimingSummary[];
}

export function StageTimeline({ stages }: StageTimelineProps) {
  if (stages.length === 0) {
    return <p className="text-xs text-muted-foreground">No stage timings recorded.</p>;
  }
  const max = Math.max(...stages.map((s) => s.duration || 0), 1);
  return (
    <ul className="flex flex-col gap-2">
      {stages.map((s) => {
        const pct = Math.max(2, Math.round((s.duration / max) * 100));
        return (
          <li key={s.key} className="flex flex-col gap-1 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-medium">{s.key}</span>
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  v{s.version}
                </span>
                {s.cached ? (
                  <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-600 dark:text-blue-400">
                    cached
                  </span>
                ) : null}
                {s.error ? (
                  <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] text-red-600 dark:text-red-400">
                    error
                  </span>
                ) : null}
              </div>
              <span className="font-mono text-muted-foreground">
                {s.duration}ms
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full",
                  s.error ? "bg-red-500" : s.cached ? "bg-blue-500" : "bg-primary",
                )}
                style={{ width: `${pct}%` }}
              />
            </div>
            {s.error ? (
              <p className="font-mono text-[11px] text-red-600 dark:text-red-400">
                {s.error}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
