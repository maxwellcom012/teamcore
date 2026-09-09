// Quick review of the sequence that just finished.
//
// Presentation only: it lists the actions saved in the closed chain in order,
// so a mistake can be corrected (or removed) without hunting the timeline.

import { Pencil, Trash2 } from "lucide-react";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import { outcomeLabel } from "@/lib/matches/outcome-labels";

export interface ReviewedEvent {
  id: string;
  eventType: string;
  outcome?: string | null;
  playerName?: string | null;
  receiverName?: string | null;
}

function mmss(ms: number | null | undefined): string {
  if (ms == null) return "—";
  const t = Math.floor(Math.max(0, ms) / 1000);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function SequenceReview({
  actions,
  startMs,
  endMs,
  onEdit,
  onDelete,
  onDismiss,
  readOnly,
}: {
  actions: readonly ReviewedEvent[];
  startMs?: number | null;
  endMs?: number | null;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onDismiss: () => void;
  readOnly?: boolean;
}) {
  if (actions.length === 0) return null;

  return (
    <div className="shrink-0 border-t bg-muted/30 p-2">
      <div className="mb-1 flex items-center gap-2">
        <span className="text-[10px] font-semibold uppercase text-muted-foreground">
          Sequence finished — {actions.length} action{actions.length === 1 ? "" : "s"}
        </span>
        <span className="tabular-nums text-[10px] text-muted-foreground">
          {mmss(startMs)} → {mmss(endMs)}
        </span>
        <button
          type="button"
          onClick={onDismiss}
          className="ml-auto text-[10px] text-muted-foreground underline-offset-2 hover:underline"
        >
          Done
        </button>
      </div>
      <ol className="space-y-1">
        {actions.map((a, i) => {
          const def = EVENT_DEF_MAP[a.eventType];
          return (
            <li
              key={a.id}
              className="flex items-center gap-2 rounded-md border bg-background px-2 py-1 text-[11px]"
            >
              <span className="tabular-nums text-muted-foreground">{i + 1}</span>
              <span className="font-medium">{def?.label ?? a.eventType}</span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {a.playerName ?? "—"}
                {a.receiverName ? ` → ${a.receiverName}` : ""}
                {a.outcome ? ` · ${outcomeLabel(a.eventType, a.outcome as never)}` : ""}
              </span>
              {!readOnly && (
                <>
                  <button
                    type="button"
                    onClick={() => onEdit(a.id)}
                    title="Edit this action"
                    className="rounded p-1 hover:bg-muted"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(a.id)}
                    title="Delete this action"
                    className="rounded p-1 text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
