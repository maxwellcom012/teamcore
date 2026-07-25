import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, Plus, XCircle } from "lucide-react";
import { format } from "date-fns";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CalendarClock } from "lucide-react";
import {
  createAvailability,
  closeAvailability,
  getCurrentAvailability,
  listPlayerAvailability,
} from "@/lib/availability.functions";
import { getPlayer } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { AvailabilityBadge, SourceBadge } from "@/components/players/availability-badge";
import { usePermissions } from "@/hooks/use-permissions";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/players/$id/availability")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: ["availability.view", "availability.manage"],
    }),
  component: PlayerAvailabilityPage,
});

const STATES = ["available", "modified_training", "unavailable", "injured", "suspended"] as const;

function PlayerAvailabilityPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("availability.manage");
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<(typeof STATES)[number]>("available");
  const [notes, setNotes] = useState("");

  const playerQuery = useQuery({
    queryKey: qk.players.detail(id),
    queryFn: () => getPlayer({ data: { id } }),
  });

  const currentQuery = useQuery({
    queryKey: qk.availability.current(id),
    queryFn: () => getCurrentAvailability({ data: { playerId: id } }),
  });

  const listQuery = useQuery({
    queryKey: qk.availability.list(id),
    queryFn: () => listPlayerAvailability({ data: { playerId: id } }),
  });

  const create = useMutation({
    mutationFn: () =>
      createAvailability({
        data: {
          playerId: id,
          state,
          source: "manual",
          notes: notes.trim() || null,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.availability.all });

      qc.invalidateQueries({ queryKey: qk.srpe.all });
      qc.invalidateQueries({ queryKey: qk.players.all });
      qc.invalidateQueries({ queryKey: qk.players.detail(id) });
      qc.invalidateQueries({ queryKey: qk.analytics.all });
      toast.success("Availability updated");
      setOpen(false);
      setNotes("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const close = useMutation({
    mutationFn: (rowId: string) => closeAvailability({ data: { id: rowId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.availability.all });
      qc.invalidateQueries({ queryKey: qk.players.detail(id) });
      qc.invalidateQueries({ queryKey: qk.analytics.all });
      toast.success("Availability period closed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Availability"
        title={
          playerQuery.data?.full_name
            ? `Availability — ${playerQuery.data.full_name}`
            : "Availability"
        }
        description="Current state and timeline of availability changes."
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/players/$id" params={{ id }}>
                <ChevronLeft className="mr-1.5 h-4 w-4" /> Back to profile
              </Link>
            </Button>
            {canManage && (
              <Button size="sm" onClick={() => setOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" /> New entry
              </Button>
            )}
          </div>
        }
      />

      <div className="rounded-xl border border-border bg-card p-6">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">Current state</div>
        <div className="mt-2 flex items-center gap-3">
          <AvailabilityBadge state={currentQuery.data?.state} />
          {currentQuery.data?.state == null && (
            <span className="text-sm text-muted-foreground">No availability record.</span>
          )}
        </div>
      </div>

      {listQuery.isLoading ? (
        <LoadingRows rows={5} />
      ) : listQuery.error ? (
        <ErrorState
          message={(listQuery.error as Error).message}
          reset={() => listQuery.refetch()}
        />
      ) : (listQuery.data ?? []).length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No availability history"
          description="Add a manual entry to start tracking availability."
        />
      ) : (
        <ol className="relative flex flex-col gap-3 border-l border-border/60 pl-6">
          {(listQuery.data ?? []).map((row) => (
            <li key={row.id} className="relative">
              <span className="absolute -left-[27px] top-2 h-3 w-3 rounded-full border-2 border-background bg-primary" />
              <div className="rounded-lg border border-border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AvailabilityBadge state={row.state} />
                    <SourceBadge source={row.source} />
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {format(new Date(row.effective_from), "PPP p")}
                    {row.effective_to
                      ? ` → ${format(new Date(row.effective_to), "PPP p")}`
                      : " → open"}
                  </div>
                </div>
                {row.notes && (
                  <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                    {row.notes}
                  </p>
                )}
                {row.effective_to === null && canManage && row.source !== "injury" && (
                  <div className="mt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => close.mutate(row.id)}
                      disabled={close.isPending}
                    >
                      <XCircle className="mr-1.5 h-4 w-4" /> Close now
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New availability entry</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>State</Label>
              <Select value={state} onValueChange={(v) => setState(v as (typeof STATES)[number])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATES.map((s) => (
                    <SelectItem key={s} value={s} className="capitalize">
                      {s.replace("_", " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Notes</Label>
              <Textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional context"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Source will be recorded as <strong>manual</strong>. Any open period is closed
              automatically.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => create.mutate()} disabled={create.isPending}>
              {create.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
