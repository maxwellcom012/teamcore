import { useMemo } from "react";
import { formatSeconds } from "@/lib/time-breakdown/excel/time";
import type { StoredActionRow } from "@/lib/time-breakdown/core/types";
import { categoryColor } from "@/lib/time-breakdown/core/action-catalog";

interface Props {
  rows: StoredActionRow[];
  className?: string;
}

// Horizontal timeline: one row per action, dots at each timestamp.
// X-axis auto-scales to the max timestamp across all rows (supports 45'+).
export function HalfTimeline({ rows, className }: Props) {
  const { max, ticks } = useMemo(() => {
    const all = rows.flatMap((r) => r.timestamps_seconds);
    const maxSec = Math.max(60, ...all);
    const step = maxSec > 3600 ? 600 : maxSec > 1800 ? 300 : 120; // 10' / 5' / 2'
    const t: number[] = [];
    for (let s = 0; s <= maxSec; s += step) t.push(s);
    if (t[t.length - 1] !== maxSec) t.push(maxSec);
    return { max: maxSec, ticks: t };
  }, [rows]);

  if (rows.length === 0) return null;

  return (
    <div className={"rounded-xl border border-border/60 bg-card/40 p-4 " + (className ?? "")}>
      <div className="mb-3 flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: categoryColor("attacking") }} />
          Attacking
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: categoryColor("defending") }} />
          Defending
        </span>
      </div>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.id} className="grid grid-cols-[10rem_1fr] items-center gap-3">
            <div className="truncate text-xs font-medium" title={r.action_label}>
              {r.action_label}
              <span className="ml-1 text-muted-foreground">({r.total_count})</span>
            </div>
            <div className="relative h-6 rounded bg-muted/50">
              {r.timestamps_seconds.map((t, i) => (
                <span
                  key={i}
                  title={formatSeconds(t)}
                  className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-background shadow-sm"
                  style={{
                    left: `${(t / max) * 100}%`,
                    background: categoryColor(r.category),
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="relative mt-2 ml-[10.75rem] h-4 text-[10px] text-muted-foreground">
        {ticks.map((t) => (
          <span
            key={t}
            className="absolute -translate-x-1/2"
            style={{ left: `${(t / max) * 100}%` }}
          >
            {formatSeconds(t)}
          </span>
        ))}
      </div>
    </div>
  );
}
