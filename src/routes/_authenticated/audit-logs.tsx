import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ScrollText, Search, ChevronLeft, ChevronRight, X } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import {
  listAuditLogs,
  listAuditEntityTypes,
  getAuditLog,
  type AuditAction,
  type AuditFilters,
} from "@/lib/audit.functions";

export const Route = createFileRoute("/_authenticated/audit-logs")({
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "audit.view" }),
  component: AuditLogsPage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

const ACTIONS: AuditAction[] = ["create", "update", "delete", "restore"];

function actionVariant(a: AuditAction) {
  switch (a) {
    case "create":
      return "default" as const;
    case "update":
      return "secondary" as const;
    case "delete":
      return "destructive" as const;
    case "restore":
      return "outline" as const;
  }
}

function AuditLogsPage() {
  const [search, setSearch] = useState("");
  const [entityType, setEntityType] = useState<string>("all");
  const [action, setAction] = useState<string>("all");
  const [entityId, setEntityId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  const pageSize = 25;

  const filters = useMemo<AuditFilters>(
    () => ({
      search: search.trim() || undefined,
      entityType: entityType === "all" ? undefined : entityType,
      action: action === "all" ? undefined : (action as AuditAction),
      entityId: entityId.trim() || undefined,
      fromDate: fromDate ? new Date(fromDate).toISOString() : undefined,
      toDate: toDate ? new Date(toDate + "T23:59:59").toISOString() : undefined,
      page,
      pageSize,
    }),
    [search, entityType, action, entityId, fromDate, toDate, page],
  );

  const { data, isLoading, error } = useQuery({
    queryKey: qk.audit.list(filters),
    queryFn: () => listAuditLogs({ data: filters }),
  });

  const { data: entityTypes } = useQuery({
    queryKey: qk.audit.entityTypes,
    queryFn: () => listAuditEntityTypes(),
  });

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function resetFilters() {
    setSearch("");
    setEntityType("all");
    setAction("all");
    setEntityId("");
    setFromDate("");
    setToDate("");
    setPage(1);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Administration"
        title="Audit Logs"
        description="Trace every meaningful action performed across the platform."
      />

      <div className="rounded-lg border border-border bg-card p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <Label className="text-xs">Search</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Entity or actor email"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
              />
            </div>
          </div>
          <div>
            <Label className="text-xs">Entity</Label>
            <Select
              value={entityType}
              onValueChange={(v) => {
                setPage(1);
                setEntityType(v);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All entities</SelectItem>
                {(entityTypes ?? []).map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Action</Label>
            <Select
              value={action}
              onValueChange={(v) => {
                setPage(1);
                setAction(v);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All actions</SelectItem>
                {ACTIONS.map((a) => (
                  <SelectItem key={a} value={a}>
                    {a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">From</Label>
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setPage(1);
                setFromDate(e.target.value);
              }}
            />
          </div>
          <div>
            <Label className="text-xs">To</Label>
            <Input
              type="date"
              value={toDate}
              onChange={(e) => {
                setPage(1);
                setToDate(e.target.value);
              }}
            />
          </div>
          <div className="lg:col-span-2">
            <Label className="text-xs">Entity ID</Label>
            <Input
              placeholder="Filter by exact UUID"
              value={entityId}
              onChange={(e) => {
                setPage(1);
                setEntityId(e.target.value);
              }}
            />
          </div>
          <div className="flex items-end">
            <Button variant="outline" size="sm" onClick={resetFilters}>
              <X className="mr-1 h-4 w-4" />
              Reset
            </Button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <LoadingRows rows={6} />
      ) : error ? (
        <ErrorState message={(error as Error).message} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="No audit entries"
          description="No records match the current filters."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">When</th>
                  <th className="px-3 py-2">Entity</th>
                  <th className="px-3 py-2">Entity ID</th>
                  <th className="px-3 py-2">Action</th>
                  <th className="px-3 py-2">Actor</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id} className="border-t border-border hover:bg-muted/30">
                    <td className="px-3 py-2 text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                    <td className="px-3 py-2 font-medium">{r.entity_type}</td>
                    <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                      {r.entity_id ?? "—"}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant={actionVariant(r.action)}>{r.action}</Badge>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {r.actor_name || r.actor_email || (
                        <span className="text-muted-foreground">System</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button variant="ghost" size="sm" onClick={() => setOpenId(r.id)}>
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-sm">
            <div className="text-muted-foreground">
              {total.toLocaleString()} entries · page {page} of {totalPages}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </>
      )}

      <AuditDetailDrawer id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

function AuditDetailDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data, isLoading, error } = useQuery({
    queryKey: qk.audit.detail(id ?? "none"),
    queryFn: () => getAuditLog({ data: { id: id! } }),
    enabled: !!id,
  });

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>Audit entry</SheetTitle>
        </SheetHeader>
        {isLoading ? (
          <div className="mt-6">
            <LoadingRows rows={4} />
          </div>
        ) : error ? (
          <div className="mt-6">
            <ErrorState message={(error as Error).message} />
          </div>
        ) : data ? (
          <div className="mt-4 flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-muted-foreground">When</div>
                <div>{new Date(data.created_at).toLocaleString()}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Action</div>
                <div>
                  <Badge variant={actionVariant(data.action)}>{data.action}</Badge>
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Entity</div>
                <div>{data.entity_type}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Entity ID</div>
                <div className="font-mono text-[11px] break-all">{data.entity_id ?? "—"}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Actor</div>
                <div>{data.actor_name || data.actor_email || "System"}</div>
              </div>
              <div>
                <div className="text-muted-foreground">IP</div>
                <div className="font-mono text-[11px]">{data.ip_address ?? "—"}</div>
              </div>
            </div>

            <JsonBlock label="Diff" value={data.diff} />
            <JsonBlock label="Before" value={data.before_data} />
            <JsonBlock label="After" value={data.after_data} />
            <JsonBlock label="Metadata" value={data.metadata} />
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function JsonBlock({ label, value }: { label: string; value: unknown }) {
  const empty =
    value === null ||
    value === undefined ||
    (typeof value === "object" && value !== null && Object.keys(value as object).length === 0);
  return (
    <div className="rounded-lg border border-border">
      <div className="border-b border-border bg-muted/40 px-3 py-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      {empty ? (
        <div className="px-3 py-2 text-xs text-muted-foreground">—</div>
      ) : (
        <pre className="max-h-72 overflow-auto p-3 text-[11px] leading-relaxed">
          {JSON.stringify(value, null, 2)}
        </pre>
      )}
    </div>
  );
}
