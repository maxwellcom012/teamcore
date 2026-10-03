import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { guardRoute } from "@/lib/module-guard";
import { usePermissions } from "@/hooks/use-permissions";
import {
  authorizeActivityExport,
  getActivityDataset,
  purgeActivity,
  type ActivityDataset,
} from "@/lib/activity.functions";
import {
  EVENT_LABEL,
  countBy,
  dailyActiveUsers,
  formatDuration,
  pageDurations,
  summarizeUsers,
  toCsv,
  type UserSummary,
} from "@/lib/activity/aggregate";

export const Route = createFileRoute("/_authenticated/admin/analytics/activity")({
  head: () => ({
    meta: [
      { title: "User Activity — TeamCore" },
      { name: "description", content: "Who used TeamCore, when, and what they opened." },
      { property: "og:title", content: "User Activity — TeamCore" },
      { property: "og:description", content: "Internal usage analytics for staff and players." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: ({ context }) =>
    guardRoute({ queryClient: context.queryClient, permission: "activity.view" }),
  component: ActivityPage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

type Preset = "today" | "yesterday" | "7d" | "30d" | "custom";
const ROLES = [
  ["", "All users"],
  ["player", "Players"],
  ["coach", "Coaches"],
  ["analyst", "Analysts"],
  ["staff", "Staff"],
  ["admin", "Admins"],
] as const;

function rangeFor(p: Preset, cFrom: string, cTo: string) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  if (p === "yesterday") {
    start.setDate(start.getDate() - 1);
    end.setDate(end.getDate() - 1);
  } else if (p === "7d") start.setDate(start.getDate() - 6);
  else if (p === "30d") start.setDate(start.getDate() - 29);
  else if (p === "custom" && cFrom && cTo) {
    const f = new Date(`${cFrom}T00:00:00`);
    const t = new Date(`${cTo}T00:00:00`);
    t.setDate(t.getDate() + 1);
    return { from: f, to: t };
  }
  return { from: start, to: end };
}

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" });
const fmtWhen = (iso: string | null) => (iso ? `${fmtDate(iso)} ${fmtTime(iso)}` : "—");

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function ActivityPage() {
  const { hasPermission } = usePermissions();
  const [preset, setPreset] = useState<Preset>("7d");
  const [cFrom, setCFrom] = useState("");
  const [cTo, setCTo] = useState("");
  const [role, setRole] = useState("");
  const [tab, setTab] = useState("overview");
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const { from, to } = rangeFor(preset, cFrom, cTo);

  const q = useQuery({
    queryKey: ["activity", from.toISOString(), to.toISOString(), role],
    queryFn: () =>
      getActivityDataset({
        data: { from: from.toISOString(), to: to.toISOString(), role: role || undefined },
      }),
    staleTime: 60_000,
  });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Admin · Analytics"
        title="User Activity"
        description="Who used TeamCore, when, for how long and what they opened. Usage only — not a measure of player performance."
      />
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["today", "Today"],
            ["yesterday", "Yesterday"],
            ["7d", "Last 7 days"],
            ["30d", "Last 30 days"],
            ["custom", "Custom"],
          ] as const
        ).map(([k, l]) => (
          <Button key={k} size="sm" variant={preset === k ? "default" : "outline"} onClick={() => setPreset(k)}>
            {l}
          </Button>
        ))}
        {preset === "custom" && (
          <>
            <Input type="date" className="w-40" value={cFrom} onChange={(e) => setCFrom(e.target.value)} />
            <Input type="date" className="w-40" value={cTo} onChange={(e) => setCTo(e.target.value)} />
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {ROLES.map(([k, l]) => (
          <Button key={k} size="sm" variant={role === k ? "secondary" : "ghost"} onClick={() => setRole(k)}>
            {l}
          </Button>
        ))}
      </div>

      {q.isLoading ? (
        <LoadingRows />
      ) : q.error ? (
        <ErrorState message={(q.error as Error).message} reset={() => q.refetch()} />
      ) : q.data ? (
        <>
          {q.data.truncated && (
            <p className="text-xs text-muted-foreground">
              This range is very large; only the first 50,000 records are included. Narrow the dates.
            </p>
          )}
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="flex h-auto flex-wrap">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="users">Users</TabsTrigger>
              <TabsTrigger value="players">Players</TabsTrigger>
              <TabsTrigger value="pages">Pages & Features</TabsTrigger>
              <TabsTrigger value="sessions">Sessions</TabsTrigger>
              <TabsTrigger value="timeline">Activity Timeline</TabsTrigger>
            </TabsList>
            <TabsContent value="overview">
              <Overview ds={q.data} from={from} to={to} />
            </TabsContent>
            <TabsContent value="users">
              <UsersTable
                rows={summarizeUsers(q.data)}
                onOpen={(id) => {
                  setSelectedUser(id);
                  setTab("timeline");
                }}
              />
            </TabsContent>
            <TabsContent value="players">
              <UsersTable
                players
                rows={summarizeUsers(q.data).filter((u) => u.role === "player")}
                onOpen={(id) => {
                  setSelectedUser(id);
                  setTab("timeline");
                }}
              />
            </TabsContent>
            <TabsContent value="pages">
              <Pages ds={q.data} />
            </TabsContent>
            <TabsContent value="sessions">
              <Sessions ds={q.data} />
            </TabsContent>
            <TabsContent value="timeline">
              <Timeline ds={q.data} userId={selectedUser} onUser={setSelectedUser} />
            </TabsContent>
          </Tabs>
          <div className="flex flex-wrap gap-2">
            {hasPermission("activity.export") && <ExportButton ds={q.data} />}
            {hasPermission("activity.manage") && <PurgeButton />}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-2xl font-semibold tabular-nums">{value}</div>
        {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
      </CardContent>
    </Card>
  );
}

function TopList({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1.5 text-sm">
        {rows.length === 0 && <span className="text-muted-foreground">No activity in this range.</span>}
        {rows.slice(0, 8).map(([k, n]) => (
          <div key={k} className="flex justify-between gap-3">
            <span className="truncate">{k}</span>
            <span className="tabular-nums text-muted-foreground">{n}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function Overview({ ds, from, to }: { ds: ActivityDataset; from: Date; to: Date }) {
  const views = ds.events.filter((e) => e.event_type === "page_view");
  const activeUsers = new Set(ds.sessions.filter((s) => s.active_seconds > 0).map((s) => s.user_id)).size;
  const activeSessions = ds.sessions.filter((s) => s.active_seconds > 0);
  const total = ds.sessions.reduce((a, s) => a + s.active_seconds, 0);
  const dau = dailyActiveUsers(ds, from, to);
  const matchViews = countBy(
    ds.events.filter((e) => e.event_type === "match_opened"),
    (e) => (e.match_id ? (ds.matches[e.match_id] ?? "Removed match") : null),
  );
  const playerViews = countBy(
    ds.events.filter((e) => e.event_type === "player_profile_opened"),
    (e) => (e.player_id ? (ds.players[e.player_id] ?? "Removed player") : null),
  );
  const reports = countBy(
    views.filter((e) => ["visualization", "analysis", "time-breakdown", "sequences"].includes(e.feature ?? "")),
    (e) => e.page_name,
  );
  const clips = ds.events.filter((e) => e.event_type === "clip_opened").length;
  return (
    <div className="flex flex-col gap-4 pt-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Active users" value={activeUsers} />
        <Stat label="Sessions" value={activeSessions.length} hint="with real use" />
        <Stat label="Total active time" value={formatDuration(total)} hint="idle time excluded" />
        <Stat
          label="Avg session"
          value={activeSessions.length ? formatDuration(total / activeSessions.length) : "—"}
        />
      </div>
      {dau.length > 1 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Daily active users</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dau}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" fontSize={11} stroke="var(--muted-foreground)" />
                <YAxis allowDecimals={false} fontSize={11} stroke="var(--muted-foreground)" width={28} />
                <Tooltip />
                <Bar dataKey="users" fill="var(--primary)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <TopList title="Most visited pages" rows={countBy(views, (e) => e.page_name)} />
        <TopList title="Most viewed matches" rows={matchViews} />
        <TopList title="Most viewed players" rows={playerViews} />
        <TopList title="Most viewed reports" rows={reports} />
      </div>
      <p className="text-xs text-muted-foreground">Video clips opened: {clips}</p>
    </div>
  );
}

type SortKey = keyof Pick<
  UserSummary,
  "name" | "lastActive" | "activeDays" | "sessions" | "activeSeconds" | "pageViews" | "videosViewed"
>;

function UsersTable({
  rows,
  onOpen,
  players,
}: {
  rows: UserSummary[];
  onOpen: (id: string) => void;
  players?: boolean;
}) {
  const [sort, setSort] = useState<SortKey>("lastActive");
  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const x = a[sort] ?? "";
        const y = b[sort] ?? "";
        return sort === "name" ? String(x).localeCompare(String(y)) : x < y ? 1 : x > y ? -1 : 0;
      }),
    [rows, sort],
  );
  const cols: [SortKey, string][] = [
    ["name", players ? "Player" : "User"],
    ["lastActive", "Last active"],
    ["activeDays", "Active days"],
    ["sessions", "Sessions"],
    ["activeSeconds", "Active time"],
    ["pageViews", "Pages viewed"],
    ["videosViewed", "Videos viewed"],
  ];
  if (!rows.length) return <p className="pt-4 text-sm text-muted-foreground">No activity in this range.</p>;
  return (
    <div className="mt-3 overflow-x-auto rounded-md border border-border">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            {cols.map(([k, l]) => (
              <th key={k} className="cursor-pointer px-3 py-2" onClick={() => setSort(k)}>
                {l}
                {sort === k ? " ↓" : ""}
              </th>
            ))}
            {!players && <th className="px-3 py-2">Role</th>}
            <th className="px-3 py-2">Last login</th>
            <th className="px-3 py-2">Matches</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((u) => (
            <tr key={u.userId} className="cursor-pointer border-t border-border hover:bg-muted/30" onClick={() => onOpen(u.userId)}>
              <td className="px-3 py-2 font-medium">{u.name}</td>
              <td className="px-3 py-2">{fmtWhen(u.lastActive)}</td>
              <td className="px-3 py-2 tabular-nums">{u.activeDays}</td>
              <td className="px-3 py-2 tabular-nums">{u.sessions}</td>
              <td className="px-3 py-2 tabular-nums">{formatDuration(u.activeSeconds)}</td>
              <td className="px-3 py-2 tabular-nums">{u.pageViews}</td>
              <td className="px-3 py-2 tabular-nums">{u.videosViewed}</td>
              {!players && (
                <td className="px-3 py-2">
                  <Badge variant="outline">{u.role ?? "—"}</Badge>
                </td>
              )}
              <td className="px-3 py-2">{fmtWhen(u.lastLogin)}</td>
              <td className="px-3 py-2 tabular-nums">{u.matchesViewed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Pages({ ds }: { ds: ActivityDataset }) {
  const views = ds.events.filter((e) => e.event_type === "page_view");
  const durations = pageDurations(ds.events);
  const rows = countBy(views, (e) => e.page_name);
  const features = countBy(views, (e) => e.feature);
  return (
    <div className="grid gap-3 pt-3 md:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Pages</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-1.5 text-sm">
          {rows.map(([p, n]) => {
            const d = durations.get(p);
            return (
              <div key={p} className="flex justify-between gap-3">
                <span className="truncate">{p}</span>
                <span className="tabular-nums text-muted-foreground">
                  {n} views{d && d.n ? ` · avg ${formatDuration(d.total / d.n / 1000)}` : ""}
                </span>
              </div>
            );
          })}
        </CardContent>
      </Card>
      <TopList title="Modules used" rows={features} />
    </div>
  );
}

function Sessions({ ds }: { ds: ActivityDataset }) {
  const names = new Map(ds.users.map((u) => [u.id, u.name]));
  const rows = [...ds.sessions].reverse().slice(0, 300);
  return (
    <div className="mt-3 overflow-x-auto rounded-md border border-border">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            {["User", "Started", "Last activity", "Ended", "Active time", "Device"].map((h) => (
              <th key={h} className="px-3 py-2">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id} className="border-t border-border">
              <td className="px-3 py-2">{names.get(s.user_id) ?? "—"}</td>
              <td className="px-3 py-2">{fmtWhen(s.started_at)}</td>
              <td className="px-3 py-2">{fmtWhen(s.last_activity_at)}</td>
              <td className="px-3 py-2">{s.ended_at ? `${fmtTime(s.ended_at)} · ${s.end_reason ?? ""}` : "—"}</td>
              <td className="px-3 py-2 tabular-nums">{formatDuration(s.active_seconds)}</td>
              <td className="px-3 py-2 text-muted-foreground">
                {[s.device_type, s.browser, s.operating_system].filter(Boolean).join(" · ")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TIMELINE_TYPES = new Set(["login", "logout", "page_view", "clip_opened", "video_opened", "session_end"]);

function Timeline({
  ds,
  userId,
  onUser,
}: {
  ds: ActivityDataset;
  userId: string | null;
  onUser: (id: string) => void;
}) {
  const users = [...ds.users].sort((a, b) => a.name.localeCompare(b.name));
  const exits = new Map<string, number>();
  const events = ds.events.filter((e) => e.user_id === userId);
  // Pair each page view with the next exit of the same route for its duration.
  const pending = new Map<string, string>();
  for (const e of events) {
    if (e.event_type === "page_view" && e.route) pending.set(e.route, e.id);
    if (e.event_type === "page_exit" && e.route && pending.has(e.route)) {
      exits.set(pending.get(e.route)!, e.duration_ms ?? 0);
      pending.delete(e.route);
    }
  }
  const shown = events.filter((e) => TIMELINE_TYPES.has(e.event_type)).reverse();
  const byDay = new Map<string, typeof shown>();
  for (const e of shown) {
    const k = fmtDate(e.occurred_at);
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  const object = (e: (typeof shown)[number]) =>
    e.match_id
      ? `Match: ${ds.matches[e.match_id] ?? "Removed match"}`
      : e.player_id
        ? `Player: ${ds.players[e.player_id] ?? "Removed player"}`
        : "—";
  return (
    <div className="flex flex-col gap-3 pt-3">
      <div className="flex flex-wrap gap-1.5">
        {users.map((u) => (
          <Button key={u.id} size="sm" variant={u.id === userId ? "default" : "outline"} onClick={() => onUser(u.id)}>
            {u.name}
          </Button>
        ))}
      </div>
      {!userId ? (
        <p className="text-sm text-muted-foreground">Pick a user to see their day-by-day activity.</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">No activity in this range.</p>
      ) : (
        [...byDay.entries()].map(([d, list]) => (
          <Card key={d}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">{d}</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <tbody>
                  {list.map((e) => (
                    <tr key={e.id} className="border-t border-border first:border-0">
                      <td className="w-16 py-1.5 tabular-nums text-muted-foreground">{fmtTime(e.occurred_at)}</td>
                      <td className="py-1.5">{EVENT_LABEL[e.event_type] ?? e.event_type}</td>
                      <td className="py-1.5">{e.page_name ?? "—"}</td>
                      <td className="py-1.5 text-muted-foreground">{object(e)}</td>
                      <td className="py-1.5 text-right tabular-nums text-muted-foreground">
                        {exits.has(e.id) ? formatDuration(exits.get(e.id)! / 1000) : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

function ExportButton({ ds }: { ds: ActivityDataset }) {
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        try {
          await authorizeActivityExport();
        } catch {
          toast.error("You are not allowed to export activity.");
          return;
        }
        const names = new Map(ds.users.map((u) => [u.id, u]));
        const rows = ds.events.map((e) => [
          e.occurred_at,
          names.get(e.user_id)?.name ?? "",
          e.user_role,
          e.event_type,
          e.page_name,
          e.route,
          e.match_id ? (ds.matches[e.match_id] ?? "") : "",
          e.player_id ? (ds.players[e.player_id] ?? "") : "",
          e.duration_ms,
          e.device_type,
        ]);
        download(
          "teamcore-activity.csv",
          toCsv([["time", "user", "role", "event", "page", "route", "match", "player", "duration_ms", "device"], ...rows]),
        );
      }}
    >
      <Download className="mr-2 h-4 w-4" /> Export CSV
    </Button>
  );
}

function PurgeButton() {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="text-destructive"
      onClick={async () => {
        const v = window.prompt("Delete activity older than how many days? (minimum 30)", "180");
        const days = Number(v);
        if (!v || !Number.isInteger(days) || days < 30) return;
        try {
          const r = await purgeActivity({ data: { days } });
          toast.success(`Removed ${r.deleted} old activity records.`);
        } catch (e) {
          toast.error((e as Error).message);
        }
      }}
    >
      <Trash2 className="mr-2 h-4 w-4" /> Retention cleanup
    </Button>
  );
}
