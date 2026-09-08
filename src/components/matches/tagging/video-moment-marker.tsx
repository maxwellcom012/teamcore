// Automatic per-action video timing (presentation only).
//
// The moment of the action is captured when the tag opens, and its end is
// captured when the tag is saved — so the analyst just plays the video and
// saves. This strip only reports those moments and lets them be re-marked by
// hand when needed. Nothing is guessed: a repeated moment still blocks saving.

import { useState } from "react";
import { Pencil, Video } from "lucide-react";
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
  const [manual, setManual] = useState(false);
  const error = errors?.start ?? errors?.end;

  return (
    <div
      className={cn(
        "mt-3 space-y-1 rounded-md border bg-muted/30 p-2",
        error && "border-destructive/60 bg-destructive/5",
      )}
    >
      <div className="flex items-center gap-2 text-xs">
        <Video className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="text-muted-foreground">Video moment</span>
        <span className="tabular-nums font-semibold">
          {mmss(startMs)} → {endMs != null ? mmss(endMs) : "on save"}
        </span>
        <button
          type="button"
          onClick={() => setManual((v) => !v)}
          className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted-foreground underline-offset-2 hover:underline"
        >
          <Pencil className="h-3 w-3" /> Adjust
        </button>
      </div>
      {manual ? (
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onMarkStart}
            className="h-8 flex-1 rounded-md border bg-background text-[11px] hover:bg-muted/50"
          >
            Re-mark action (S)
          </button>
          <button
            type="button"
            onClick={onMarkEnd}
            className="h-8 flex-1 rounded-md border bg-background text-[11px] hover:bg-muted/50"
          >
            Re-mark end (E)
          </button>
        </div>
      ) : null}
      {error ? <p className="text-[10px] font-medium text-destructive">{error}</p> : null}
      {!error && previousEndMs != null ? (
        <p className="text-[10px] tabular-nums text-muted-foreground">
          previous action ended {mmss(previousEndMs)}
        </p>
      ) : null}
    </div>
  );
}
