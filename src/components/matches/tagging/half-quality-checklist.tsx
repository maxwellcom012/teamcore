// Compact per-half readiness checklist (read-only).

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { summarizeHalfQuality, periodLabel, type HalfQualityInput } from "@/lib/matches/half-quality";
import { cn } from "@/lib/utils";

export function HalfQualityChecklist({ events }: { events: readonly HalfQualityInput[] }) {
  const rows = summarizeHalfQuality(events);
  if (rows.length === 0) return null;

  return (
    <div className="shrink-0 border-t p-2">
      <div className="mb-1 text-[10px] font-semibold uppercase text-muted-foreground">
        Half readiness
      </div>
      <div className="space-y-1">
        {rows.map((r) => (
          <div
            key={r.period}
            className={cn(
              "flex items-center gap-2 rounded-md border px-2 py-1 text-[11px]",
              r.clean ? "border-emerald-500/30 bg-emerald-500/5" : "border-amber-500/30 bg-amber-500/5",
            )}
          >
            {r.clean ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            )}
            <span className="font-medium">{periodLabel(r.period)}</span>
            <span className="tabular-nums text-muted-foreground">{r.total} tagged</span>
            <span className="ml-auto flex gap-2 tabular-nums text-muted-foreground">
              {r.missingStart > 0 && <span>{r.missingStart} no point</span>}
              {r.missingReceiver > 0 && <span>{r.missingReceiver} no receiver</span>}
              {r.missingVideo > 0 && <span>{r.missingVideo} no video</span>}
              {r.clean && <span>complete</span>}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
