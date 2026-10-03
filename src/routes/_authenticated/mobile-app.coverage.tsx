import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BellOff, BellRing, Download, Send, Users } from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getNotificationCoverage,
  nudgePlayersToEnableNotifications,
  type CoverageRow,
  type CoverageState,
} from "@/lib/notification-coverage.functions";
import { qk } from "@/lib/query-keys";

export const Route = createFileRoute("/_authenticated/mobile-app/coverage")({
  component: NotificationCoveragePage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

const STATE_META: Record<CoverageState, { label: string; hint: string; className: string }> = {
  enabled: {
    label: "Notifications on",
    hint: "At least one device is registered and reachable.",
    className: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  },
  silent: {
    label: "Silent device",
    hint: "Registered but unreachable for 14+ days — app likely removed.",
    className: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  },
  revoked: {
    label: "Turned off",
    hint: "Had notifications before, now no valid device.",
    className: "bg-red-500/15 text-red-600 border-red-500/30",
  },
  never: {
    label: "Never enabled",
    hint: "Has an account but never allowed notifications.",
    className: "bg-slate-500/15 text-slate-600 border-slate-500/30",
  },
  no_account: {
    label: "No login yet",
    hint: "Player has no linked account, so nothing can be sent.",
    className: "bg-sky-500/15 text-sky-600 border-sky-500/30",
  },
};

type Filter = "all" | "unreachable" | CoverageState;

function fmt(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
}

function NotificationCoveragePage() {
  const queryClient = useQueryClient();
  const load = useServerFn(getNotificationCoverage);
  const nudge = useServerFn(nudgePlayersToEnableNotifications);

  const [filter, setFilter] = useState<Filter>("unreachable");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string[]>([]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: qk.notificationCoverage.board(),
    queryFn: () => load(),
    staleTime: 0,
  });

  const nudgeMutation = useMutation({
    mutationFn: (playerIds: string[]) => nudge({ data: { playerIds } }),
    onSuccess: (res) => {
      toast.success(
        `Reminder sent to ${res.queued} player${res.queued === 1 ? "" : "s"}${
          res.skipped > 0 ? ` · ${res.skipped} skipped (no login)` : ""
        }`,
      );
      setSelected([]);
      queryClient.invalidateQueries({ queryKey: qk.notificationCoverage.all });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to send reminder");
    },
  });

  const rows = useMemo(() => {
    const all = data?.rows ?? [];
    const term = q.trim().toLowerCase();
    return all.filter((r) => {
      const matchesFilter =
        filter === "all"
          ? true
          : filter === "unreachable"
            ? r.state !== "enabled"
            : r.state === filter;
      const matchesTerm =
        !term ||
        r.playerName.toLowerCase().includes(term) ||
        (r.email ?? "").toLowerCase().includes(term);
      return matchesFilter && matchesTerm;
    });
  }, [data, filter, q]);

  const selectableIds = rows.filter((r) => r.profileId).map((r) => r.playerId);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.includes(id));

  function toggleAll() {
    setSelected(allSelected ? [] : selectableIds);
  }

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function exportCsv() {
    const header = [
      "Player",
      "Jersey",
      "Email",
      "State",
      "Active devices",
      "Device types",
      "Last device reachable",
      "First registered",
      "Turned off at",
      "Last app activity",
    ];
    const lines = [header.join(",")].concat(
      rows.map((r) =>
        [
          r.playerName,
          r.jerseyNumber ?? "",
          r.email ?? "",
          STATE_META[r.state].label,
          r.activeDevices,
          r.deviceTypes.join(" / "),
          r.lastDeviceSeenAt ?? "",
          r.firstRegisteredAt ?? "",
          r.revokedAt ?? "",
          r.lastActivityAt ?? "",
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(","),
      ),
    );
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `notification-coverage-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const s = data?.summary;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <SummaryCard
          icon={BellRing}
          label="Notifications on"
          value={s?.enabled ?? 0}
          tone="text-emerald-600"
        />
        <SummaryCard
          icon={BellOff}
          label="Silent devices"
          value={s?.silent ?? 0}
          tone="text-amber-600"
        />
        <SummaryCard icon={BellOff} label="Turned off" value={s?.revoked ?? 0} tone="text-red-600" />
        <SummaryCard icon={BellOff} label="Never enabled" value={s?.never ?? 0} />
        <SummaryCard icon={Users} label="No login yet" value={s?.noAccount ?? 0} />
      </div>

      <Card className="shadow-card">
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="font-display">Notification coverage</CardTitle>
              <CardDescription>
                Every player on the roster with the reason they can or cannot receive notifications.
                Silent devices usually mean the installed app was deleted; “Turned off” means
                notification permission was revoked.
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
                <Download className="mr-1 h-4 w-4" />
                Export CSV
              </Button>
              <Button
                size="sm"
                onClick={() => nudgeMutation.mutate(selected)}
                disabled={selected.length === 0 || nudgeMutation.isPending}
              >
                <Send className="mr-1 h-4 w-4" />
                Remind {selected.length > 0 ? `(${selected.length})` : ""}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
              <TabsList>
                <TabsTrigger value="unreachable">Needs action</TabsTrigger>
                <TabsTrigger value="enabled">Enabled</TabsTrigger>
                <TabsTrigger value="revoked">Turned off</TabsTrigger>
                <TabsTrigger value="silent">Silent</TabsTrigger>
                <TabsTrigger value="never">Never</TabsTrigger>
                <TabsTrigger value="all">All</TabsTrigger>
              </TabsList>
            </Tabs>
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search player or email"
              className="w-full sm:w-64"
            />
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <LoadingRows rows={5} />
          ) : isError ? (
            <ErrorState
              message={error instanceof Error ? error.message : "Failed to load coverage"}
              reset={() => refetch()}
            />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={BellRing}
              title="Nothing to show"
              description="No players match this filter."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        checked={allSelected}
                        onCheckedChange={toggleAll}
                        aria-label="Select all"
                      />
                    </TableHead>
                    <TableHead>Player</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Devices</TableHead>
                    <TableHead>Last reachable</TableHead>
                    <TableHead>Last app activity</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row: CoverageRow) => {
                    const meta = STATE_META[row.state];
                    return (
                      <TableRow key={row.playerId}>
                        <TableCell>
                          <Checkbox
                            checked={selected.includes(row.playerId)}
                            onCheckedChange={() => toggle(row.playerId)}
                            disabled={!row.profileId}
                            aria-label={`Select ${row.playerName}`}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">
                            {row.jerseyNumber !== null && (
                              <span className="mr-1 text-muted-foreground">
                                #{row.jerseyNumber}
                              </span>
                            )}
                            {row.playerName}
                          </div>
                          {row.email && (
                            <div className="text-xs text-muted-foreground">{row.email}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={meta.className}>
                            {meta.label}
                          </Badge>
                          <div className="mt-1 max-w-[16rem] text-xs text-muted-foreground">
                            {meta.hint}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">
                          {row.activeDevices > 0 ? (
                            <>
                              <div className="font-medium">{row.activeDevices} active</div>
                              <div className="text-xs capitalize text-muted-foreground">
                                {row.deviceTypes.join(" · ")}
                              </div>
                            </>
                          ) : (
                            <span className="text-muted-foreground">None</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {row.state === "revoked" ? (
                            <>
                              <div>Turned off</div>
                              <div className="text-xs">{fmt(row.revokedAt)}</div>
                            </>
                          ) : (
                            <>
                              <div>{fmt(row.lastDeviceSeenAt)}</div>
                              {row.daysSinceDeviceSeen !== null && (
                                <div className="text-xs">{row.daysSinceDeviceSeen}d ago</div>
                              )}
                            </>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          <div>{fmt(row.lastActivityAt)}</div>
                          {row.daysSinceActivity !== null && (
                            <div className="text-xs">{row.daysSinceActivity}d ago</div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof BellRing;
  label: string;
  value: number;
  tone?: string;
}) {
  return (
    <Card className="shadow-card">
      <CardContent className="flex flex-col gap-1 p-4">
        <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
          <Icon className="h-4 w-4" />
          {label}
        </div>
        <p className={`font-display text-2xl ${tone ?? ""}`}>{value}</p>
      </CardContent>
    </Card>
  );
}
