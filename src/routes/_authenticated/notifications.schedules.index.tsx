import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, Plus, Search } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { qk } from "@/lib/query-keys";
import { listNotificationSchedules } from "@/lib/notifications.functions";
import {
  NOTIFICATION_MODULE_KEYS,
  NOTIFICATION_TYPES,
  computeNextExecution,
  formatFrequency,
} from "@/lib/notifications.shared";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/notifications/schedules/")({
  component: SchedulesPage,
});

function SchedulesPage() {
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");

  const [q, setQ] = useState("");
  const [type, setType] = useState<string>("__all");
  const [moduleKey, setModuleKey] = useState<string>("__all");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");

  const filters = {
    q: q || undefined,
    type: type === "__all" ? undefined : type,
    module_key: moduleKey === "__all" ? undefined : moduleKey,
    status,
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: qk.notifications.schedules(filters),
    queryFn: () => listNotificationSchedules({ data: filters }),
  });

  const rows = data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Notifications"
        title="Schedules"
        description="Scheduled notification runs."
        actions={
          canManage ? (
            <Button asChild size="sm">
              <Link to="/notifications/schedules/new">
                <Plus className="mr-1.5 h-4 w-4" /> New schedule
              </Link>
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search name"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">All types</SelectItem>
            {NOTIFICATION_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={moduleKey} onValueChange={setModuleKey}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Module" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all">All modules</SelectItem>
            {NOTIFICATION_MODULE_KEYS.map((m) => (
              <SelectItem key={m} value={m}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <LoadingRows rows={5} />
      ) : error ? (
        <ErrorState message={(error as Error).message} reset={() => refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="No schedules"
          description="Create your first notification schedule."
        />
      ) : (
        <div className="rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Template</TableHead>
                <TableHead>Frequency</TableHead>
                <TableHead>Next</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((s) => {
                const next = s.is_active
                  ? computeNextExecution(s.reminder_times, s.days_of_week)
                  : null;
                return (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">
                      <Link
                        to="/notifications/schedules/$id"
                        params={{ id: s.id }}
                        className="hover:underline"
                      >
                        {s.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs">{s.type}</TableCell>
                    <TableCell className="text-xs">{s.template ? s.template.name : "—"}</TableCell>
                    <TableCell className="text-xs">
                      {formatFrequency(s.reminder_times, s.days_of_week)}
                    </TableCell>
                    <TableCell className="text-xs">{next ? next.toLocaleString() : "—"}</TableCell>
                    <TableCell>
                      <Badge variant={s.is_active ? "default" : "secondary"}>
                        {s.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
