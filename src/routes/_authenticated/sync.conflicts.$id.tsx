import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, GitMerge, ShieldCheck, User } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  getSyncConflict,
  resolveSyncConflict,
  type ConflictResolutionChoice,
} from "@/lib/sync.functions";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/sync/conflicts/$id")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: ["notifications.view", "notifications.manage"],
    }),
  component: SyncConflictDetailPage,
});


function JsonBlock({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <pre className="max-h-80 overflow-auto rounded bg-muted/40 p-2 text-xs">
        {JSON.stringify(value ?? null, null, 2)}
      </pre>
    </div>
  );
}

function SyncConflictDetailPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");

  const [notes, setNotes] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: qk.sync.conflict(id),
    queryFn: () => getSyncConflict({ data: { id } }),
  });

  const resolve = useMutation({
    mutationFn: (resolution: ConflictResolutionChoice) =>
      resolveSyncConflict({
        data: { conflictId: id, resolution, notes: notes.trim() || undefined },
      }),
    onSuccess: (r) => {
      toast.success(`Conflict resolved (${r.resolution})`);
      qc.invalidateQueries({ queryKey: qk.sync.all });
      navigate({ to: "/sync/conflicts" });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (isLoading) return <LoadingRows rows={4} />;
  if (error) return <ErrorState message={(error as Error).message} />;
  if (!data?.conflict) return <ErrorState message="Conflict not found" />;

  const c = data.conflict;
  const q = data.queueItem;
  const isResolved = c.resolution !== "unresolved";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Operations"
        title={`${c.entity_type} conflict`}
        description={c.reason ?? "Divergence detected between client and server payloads."}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/sync/conflicts">
              <ArrowLeft className="mr-1 h-4 w-4" />
              Back to conflicts
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-xs uppercase text-muted-foreground">Status</div>
          <div className="mt-1">
            <Badge variant={isResolved ? "outline" : "destructive"}>{c.resolution}</Badge>
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-xs uppercase text-muted-foreground">Entity ID</div>
          <div className="mt-1 font-mono text-xs">{c.entity_id ?? "—"}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-xs uppercase text-muted-foreground">Created</div>
          <div className="mt-1 text-xs">{new Date(c.created_at).toLocaleString()}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-xs uppercase text-muted-foreground">Resolved</div>
          <div className="mt-1 text-xs">
            {c.resolved_at ? new Date(c.resolved_at).toLocaleString() : "—"}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <JsonBlock label="Incoming (client)" value={c.incoming} />
        <JsonBlock label="Current (server)" value={c.current} />
      </div>

      <JsonBlock label="Metadata" value={c.metadata} />

      {q && (
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="mb-2 text-sm font-medium">Linked queue item</div>
          <div className="grid grid-cols-2 gap-3 text-xs md:grid-cols-4">
            <div>
              <div className="text-muted-foreground">Op</div>
              <div>{q.action}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Status</div>
              <div>{q.status}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Attempts</div>
              <div>{q.retry_count}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Last error</div>
              <div className="truncate">{q.last_error ?? "—"}</div>
            </div>
          </div>
        </div>
      )}

      {canManage && !isResolved && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <div className="text-sm font-medium">Resolve conflict</div>
          <Textarea
            placeholder="Optional notes about the decision"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => resolve.mutate("keep_local")}
              disabled={resolve.isPending}
            >
              <User className="mr-1 h-4 w-4" />
              Keep local (client wins)
            </Button>
            <Button
              variant="outline"
              onClick={() => resolve.mutate("keep_remote")}
              disabled={resolve.isPending}
            >
              <ShieldCheck className="mr-1 h-4 w-4" />
              Keep remote (server wins)
            </Button>
            <Button
              onClick={() => resolve.mutate("merge_manual")}
              disabled={resolve.isPending}
            >
              <GitMerge className="mr-1 h-4 w-4" />
              Mark merged manually
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
