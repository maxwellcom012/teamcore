// Tagging change history. Read-only view of every recorded create / edit /
// delete / restore for a match's events, plus one-click recovery.
//
// Safety: history rows are written by a database trigger and are never edited
// or removed here. Restoring writes the stored snapshot back onto the same
// event row (same id, same match) — it never invents values and never deletes
// history; the restore itself is recorded as a new revision.

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { History, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  listEventRevisions,
  restoreDeletedEvents,
  restoreEventRevision,
  type EventRevision,
} from "@/lib/matches.functions";
import { qk } from "@/lib/query-keys";

const OP_LABEL: Record<EventRevision["operation"], string> = {
  insert: "Created",
  update: "Edited",
  soft_delete: "Deleted",
  restore: "Restored",
};

const OP_CLASS: Record<EventRevision["operation"], string> = {
  insert: "border-emerald-500/50 text-emerald-600",
  update: "border-sky-500/50 text-sky-600",
  soft_delete: "border-destructive/50 text-destructive",
  restore: "border-amber-500/50 text-amber-600",
};

function snapLabel(snapshot: Record<string, unknown>): string {
  const type = String(snapshot["event_type"] ?? "event").replace(/_/g, " ");
  const minute = Number(snapshot["minute"] ?? 0);
  const second = Number(snapshot["second"] ?? 0);
  const outcome = snapshot["outcome"] ? ` · ${String(snapshot["outcome"])}` : "";
  return `${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")} · ${type}${outcome}`;
}

export function EventHistoryDialog({
  matchId,
  readOnly = false,
}: {
  matchId: string;
  readOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "deleted">("all");
  const qc = useQueryClient();

  const revisionsQ = useQuery({
    queryKey: ["match-event-revisions", matchId],
    queryFn: () => listEventRevisions({ data: { matchId } }),
    enabled: open,
  });

  const rows = useMemo(() => {
    const all = (revisionsQ.data ?? []) as EventRevision[];
    return filter === "deleted" ? all.filter((r) => r.operation === "soft_delete") : all;
  }, [revisionsQ.data, filter]);

  const deletedCount = useMemo(
    () => ((revisionsQ.data ?? []) as EventRevision[]).filter((r) => r.operation === "soft_delete").length,
    [revisionsQ.data],
  );

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: qk.matches.events(matchId) }),
      qc.invalidateQueries({ queryKey: ["match-event-revisions", matchId] }),
    ]);
  };

  const restoreOne = useMutation({
    mutationFn: (revisionId: string) => restoreEventRevision({ data: { revisionId } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Event restored to this version");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const restoreAllDeleted = useMutation({
    mutationFn: () => restoreDeletedEvents({ data: { matchId } }),
    onSuccess: async (res) => {
      await refresh();
      const n = (res as { restored: number }).restored;
      toast.success(n ? `Restored ${n} deleted event${n === 1 ? "" : "s"}` : "No deleted events found");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="ghost" className="gap-1">
          <History className="h-4 w-4" />
          History
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Tagging history</DialogTitle>
          <DialogDescription>
            Every change to this match&apos;s tagged events is recorded. Restore any earlier version
            of an event, or bring back events that were deleted by mistake.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded border bg-muted/40 p-0.5">
            {(["all", "deleted"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded px-2 py-1 text-xs ${
                  filter === f ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                }`}
              >
                {f === "all" ? "All changes" : `Deleted (${deletedCount})`}
              </button>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="ml-auto gap-1"
            disabled={readOnly || restoreAllDeleted.isPending}
            onClick={() => restoreAllDeleted.mutate()}
          >
            <RotateCcw className="h-4 w-4" />
            Restore all deleted events
          </Button>
        </div>

        <ScrollArea className="h-[55vh] rounded border">
          {revisionsQ.isLoading ? (
            <p className="p-4 text-sm text-muted-foreground">Loading history…</p>
          ) : rows.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              No recorded changes yet for this match.
            </p>
          ) : (
            <ul className="divide-y">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
                  <Badge variant="outline" className={OP_CLASS[r.operation]}>
                    {OP_LABEL[r.operation]}
                  </Badge>
                  <span className="font-medium">{snapLabel(r.snapshot)}</span>
                  <span className="text-muted-foreground">
                    v{r.revision} · {new Date(r.changed_at).toLocaleString()}
                  </span>
                  {r.operation === "update" && r.changed_fields.length > 0 && (
                    <span className="text-muted-foreground">
                      · changed: {r.changed_fields.filter((f) => f !== "updated_at").join(", ")}
                    </span>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="ml-auto h-6 gap-1 px-2 text-xs"
                    disabled={readOnly || restoreOne.isPending}
                    onClick={() =>
                      restoreOne.mutate(
                        // For a deletion, the recoverable state is the one before it.
                        r.operation === "soft_delete" ? r.id : r.id,
                      )
                    }
                    title="Put the event back into this exact state"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
