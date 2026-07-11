import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Search } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { qk } from "@/lib/query-keys";
import { listSyncConflicts } from "@/lib/sync.functions";
import { guardRoute } from "@/lib/module-guard";

export const Route = createFileRoute("/_authenticated/sync/conflicts/")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: ["notifications.view", "notifications.manage"],
    }),
  component: SyncConflictsPage,
});


function SyncConflictsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "open" | "resolved">("open");

  const filters = useMemo(
    () => ({
      search: search.trim() || undefined,
      status: status === "all" ? undefined : status,
      limit: 200,
    }),
    [search, status],
  );

  const { data, isLoading, error } = useQuery({
    queryKey: qk.sync.conflicts(filters),
    queryFn: () => listSyncConflicts({ data: filters }),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Operations"
        title="Sync conflicts"
        description="Review divergent client/server payloads and choose a resolution."
      />

      <div className="flex gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search entity or reason"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="resolved">Resolved</SelectItem>
            <SelectItem value="all">All</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <LoadingRows rows={4} />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="No conflicts"
          description="Every sync attempt was accepted cleanly."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Entity</th>
                <th className="px-3 py-2">Entity ID</th>
                <th className="px-3 py-2">Reason</th>
                <th className="px-3 py-2">Created</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id} className="border-t border-border hover:bg-muted/30">
                  <td className="px-3 py-2 font-medium">
                    <Link to="/sync/conflicts/$id" params={{ id: c.id }}>
                      {c.entity_type}
                    </Link>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                    {c.entity_id ?? "—"}
                  </td>
                  <td className="px-3 py-2 text-xs">{c.reason ?? "—"}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {new Date(c.created_at).toLocaleString()}
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant={c.resolution === "unresolved" ? "destructive" : "outline"}>
                      {c.resolution}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
