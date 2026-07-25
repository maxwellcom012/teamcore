import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Search,
  XCircle,
  ShieldAlert,
} from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";
import {
  getSyncDashboard,
  listSyncQueue,
  retryFailedSyncItems,
  retrySyncQueueItem,
  type SyncStatus,
} from "@/lib/sync.functions";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/sync/")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: ["notifications.view", "notifications.manage"],
    }),
  component: SyncDashboardPage,
});

const STATUSES: SyncStatus[] = ["pending", "syncing", "synced", "failed", "conflict"];

function statusBadge(s: SyncStatus) {
  const map: Record<
    SyncStatus,
    {
      variant: "default" | "secondary" | "outline" | "destructive";
      icon: React.ComponentType<{ className?: string }>;
    }
  > = {
    pending: { variant: "secondary", icon: Clock },
    syncing: { variant: "outline", icon: Loader2 },
    synced: { variant: "default", icon: CheckCircle2 },
    failed: { variant: "destructive", icon: XCircle },
    conflict: { variant: "destructive", icon: AlertTriangle },
  };
  const { variant, icon: Icon } = map[s];
  return (
    <Badge variant={variant} className="gap-1">
      <Icon className="h-3 w-3" />
      {s}
    </Badge>
  );
}

function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: number | string;
  hint?: string;
  tone?: "default" | "warn" | "danger" | "ok";
}) {
  const tones: Record<string, string> = {
    default: "border-border",
    warn: "border-amber-500/50",
    danger: "border-destructive/60",
    ok: "border-emerald-500/50",
  };
  return (
    <div className={`rounded-lg border ${tones[tone ?? "default"]} bg-card p-4`}>
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

function SyncDashboardPage() {
  const qc = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<SyncStatus | "all">("all");

  const filters = useMemo(
    () => ({
      search: search.trim() || undefined,
      status: status === "all" ? undefined : status,
      limit: 100,
    }),
    [search, status],
  );

  const dashboard = useQuery({
    queryKey: qk.sync.dashboard(),
    queryFn: () => getSyncDashboard(),
  });

  const queue = useQuery({
    queryKey: qk.sync.queue(filters),
    queryFn: () => listSyncQueue({ data: filters }),
  });

  const retryOne = useMutation({
    mutationFn: (id: string) => retrySyncQueueItem({ data: { id } }),
    onSuccess: () => {
      toast.success("Item requeued");
      qc.invalidateQueries({ queryKey: qk.sync.all });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const retryAll = useMutation({
    mutationFn: () => retryFailedSyncItems({ data: {} }),
    onSuccess: (r) => {
      toast.success(`Requeued ${r.retried} item(s)`);
      qc.invalidateQueries({ queryKey: qk.sync.all });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const d = dashboard.data;
  const healthTone: "ok" | "warn" | "danger" =
    d?.health === "healthy" ? "ok" : d?.health === "warning" ? "warn" : "danger";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Operations"
        title="Sync"
        description="Monitor the offline sync queue and resolve conflicts."
        actions={
          canManage ? (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/sync/conflicts">Open conflicts</Link>
              </Button>
              <Button size="sm" onClick={() => retryAll.mutate()} disabled={retryAll.isPending}>
                <RefreshCw className="mr-1 h-4 w-4" />
                Retry all failed
              </Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" asChild>
              <Link to="/sync/conflicts">Open conflicts</Link>
            </Button>
          )
        }
      />

      {dashboard.isLoading ? (
        <LoadingRows rows={2} />
      ) : dashboard.error ? (
        <ErrorState message={(dashboard.error as Error).message} />
      ) : d ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
            <StatCard
              label="Backlog"
              value={d.totals.backlog}
              tone="warn"
              hint="pending + syncing"
            />
            <StatCard
              label="Failed"
              value={d.queueStats.failed}
              tone={d.queueStats.failed > 0 ? "danger" : "default"}
            />
            <StatCard
              label="Conflicts"
              value={d.totals.openConflicts}
              tone={d.totals.openConflicts > 0 ? "danger" : "default"}
            />
            <StatCard label="Synced" value={d.queueStats.synced} tone="ok" />
            <StatCard label="Failure rate" value={`${d.totals.failureRate}%`} />
            <StatCard label="Health" value={d.health} tone={healthTone} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-lg border border-border bg-card p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-medium">
                <Activity className="h-4 w-4" />
                Recent queue activity
              </div>
              {d.recentQueue.length === 0 ? (
                <div className="text-sm text-muted-foreground">No recent activity.</div>
              ) : (
                <div className="flex flex-col divide-y divide-border">
                  {d.recentQueue.map((r) => (
                    <div key={r.id} className="flex items-center justify-between py-2 text-sm">
                      <div className="flex flex-col">
                        <span className="font-medium">
                          {r.entity_type} · {r.action}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(r.queued_at).toLocaleString()}
                          {r.retry_count > 0 && ` · ${r.retry_count} retries`}
                        </span>
                      </div>
                      {statusBadge(r.status as SyncStatus)}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-medium">
                <ShieldAlert className="h-4 w-4" />
                Recent conflicts
              </div>
              {d.recentConflicts.length === 0 ? (
                <div className="text-sm text-muted-foreground">No conflicts recorded.</div>
              ) : (
                <div className="flex flex-col divide-y divide-border">
                  {d.recentConflicts.map((c) => (
                    <Link
                      key={c.id}
                      to="/sync/conflicts/$id"
                      params={{ id: c.id }}
                      className="flex items-center justify-between py-2 text-sm hover:bg-muted/40"
                    >
                      <div className="flex flex-col">
                        <span className="font-medium">{c.entity_type}</span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(c.created_at).toLocaleString()}
                        </span>
                      </div>
                      <Badge variant={c.resolution === "unresolved" ? "destructive" : "outline"}>
                        {c.resolution}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-medium">Queue</div>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search entity / op / error"
                className="pl-8"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={status} onValueChange={(v) => setStatus(v as SyncStatus | "all")}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {queue.isLoading ? (
          <LoadingRows rows={4} />
        ) : queue.error ? (
          <ErrorState message={(queue.error as Error).message} />
        ) : !queue.data || queue.data.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No queue items"
            description="Nothing has been queued yet."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Entity</th>
                  <th className="px-3 py-2">Op</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Attempts</th>
                  <th className="px-3 py-2">Queued</th>
                  <th className="px-3 py-2">Updated</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {queue.data.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="px-3 py-2 font-medium">{r.entity_type}</td>
                    <td className="px-3 py-2">{r.action}</td>
                    <td className="px-3 py-2">{statusBadge(r.status)}</td>
                    <td className="px-3 py-2">{r.retry_count}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {new Date(r.queued_at).toLocaleString()}
                    </td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {new Date(r.updated_at).toLocaleString()}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-2">
                        {canManage && (r.status === "failed" || r.status === "conflict") && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => retryOne.mutate(r.id)}
                            disabled={retryOne.isPending}
                          >
                            <RefreshCw className="mr-1 h-3 w-3" />
                            Retry
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
