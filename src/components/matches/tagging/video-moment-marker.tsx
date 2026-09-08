// Mandatory per-action video moments (presentation only).
//
// Every tagged action carries its own two moments on the video: when it happens
// and when it ends (received / blocked / out). Nothing is guessed here: the
// analyst marks the live media position, and the tag cannot be saved until both
// moments exist and move forward in time.

import { Check, Flag, Video } from "lucide-react";
import { cn } from "@/lib/utils";

function mmss(ms: number | null | undefined): string {
  if (ms == null) return "—";
  const total = Math.floor(Math.max(0, ms) / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function VideoMomentMarker({
  startMs,
  endMs,
  previousEndMs,
  onMarkStart,
  onMarkEnd,
  errors,
}: {
  startMs?: number | null;
  endMs?: number | null;
  previousEndMs?: number | null;
  onMarkStart: () => void;
  onMarkEnd: () => void;
  errors?: { start?: string; end?: string };
}) {
  const cell = (
    label: string,
    hint: string,
    value: number | null | undefined,
    onMark: () => void,
    error?: string,
  ) => (
    <div className="flex-1 space-y-1">
      <button
        type="button"
        onClick={onMark}
        className={cn(
          "flex h-11 w-full items-center gap-2 rounded-md border px-2 text-left text-xs transition",
          value != null
            ? "border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/15"
            : error
              ? "border-destructive/60 bg-destructive/5 hover:bg-destructive/10"
              : "bg-background hover:bg-muted/50",
        )}
      >
        {value != null ? (
          <Check className="h-4 w-4 shrink-0 text-emerald-600" />
        ) : (
          <Flag className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate font-medium">{label}</span>
          <span className="truncate text-[10px] text-muted-foreground">{hint}</span>
        </span>
        <span className="shrink-0 tabular-nums font-semibold">{mmss(value)}</span>
      </button>
      {error ? <p className="text-[10px] text-destructive">{error}</p> : null}
    </div>
  );

  return (
    <div className="mt-3 space-y-1 rounded-md border bg-muted/30 p-2">
      <div className="flex items-center gap-1 text-[10px] uppercase text-muted-foreground">
        <Video className="h-3 w-3" /> Video moments (both required)
        {previousEndMs != null ? (
          <span className="ml-auto normal-case tabular-nums">
            previous action ended {mmss(previousEndMs)}
          </span>
        ) : null}
      </div>
      <div className="flex gap-2">
        {cell("Mark action (S)", "when the ball is played", startMs, onMarkStart, errors?.start)}
        {cell("Mark end (E)", "when it is received / ends", endMs, onMarkEnd, errors?.end)}
      </div>
    </div>
  );
}
