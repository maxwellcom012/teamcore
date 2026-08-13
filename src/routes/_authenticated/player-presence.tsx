import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Clock, RefreshCw, Wifi, WifiOff } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { IntelligenceTabs } from "@/components/layout/intelligence-tabs";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { qk } from "@/lib/query-keys";
import { guardRoute } from "@/lib/module-guard";
import { getPresenceBoard, type PresenceRow, type PresenceStatus } from "@/lib/presence.functions";

export const Route = createFileRoute("/_authenticated/player-presence")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: [
        "players.view",
        "players.manage",
        "wellness.view",
        "wellness.manage",
        "srpe.view",
        "srpe.manage",
      ],
    }),
  component: PlayerPresencePage,
});

const STATUS_META: Record<PresenceStatus, { label: string; className: string }> = {
  online: {
    label: "Online now",
    className: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  },
  recent: {
    label: "Active < 1h",
    className: "bg-lime-500/15 text-lime-600 border-lime-500/30",
  },
  today: { label: "Seen today", className: "bg-amber-500/15 text-amber-600 border-amber-500/30" },
  offline: { label: "Offline", className: "bg-slate-500/15 text-slate-600 border-slate-500/30" },
  never: {
    label: "Never opened app",
    className: "bg-red-500/15 text-red-600 border-red-500/30",
  },
};

function timeOf(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function lastSeenLabel(row: PresenceRow): string {
  if (!row.lastSeenAt) return "No device activity recorded";
  const m = row.minutesSinceSeen ?? 0;
  if (m < 1) return "Just now";
  if (m < 60) return `${m} min ago`;
  if (m < 60 * 24) return `${Math.floor(m / 60)}h ago`;
  const d = new Date(row.lastSeenAt);
  return `${Math.floor(m / (60 * 24))}d ago · ${d.toLocaleDateString()} ${timeOf(row.lastSeenAt)}`;
}

type Filter = "all" | "online" | "offline" | "ignored";

function PlayerPresencePage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const query = useQuery({
    queryKey: qk.presence.board(date),
    queryFn: () => getPresenceBoard({ data: { date } }),
    refetchInterval: 60_000,
    staleTime: 0,
  });

  const rows = useMemo(() => {
    const all = query.data?.rows ?? [];
    const term = q.trim().toLowerCase();
    return all.filter((r) => {
      if (term && !r.playerName.toLowerCase().includes(term)) return false;
      if (filter === "online") return r.status === "online" || r.status === "recent";
      if (filter === "offline") return r.status === "offline" || r.status === "never";
      if (filter === "ignored") return r.ignoredSurvey;
      return true;
    });
  }, [query.data, q, filter]);

  const s = query.data?.summary;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Squad · Intelligence"
        title="Player presence"
        description="Who is on their device right now, when each player was last active, and whether they opened the app on a day they skipped Wellness or RPE."
        actions={
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        }
      />

      <IntelligenceTabs />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Online now" value={s?.online ?? 0} icon={Wifi} tone="text-emerald-600" />
        <StatCard label="Active < 1h" value={s?.recent ?? 0} icon={Clock} tone="text-lime-600" />
        <StatCard
          label="Offline"
          value={(s?.offline ?? 0) + (s?.neverSeen ?? 0)}
          icon={WifiOff}
          tone="text-muted-foreground"
        />
        <StatCard
          label="Online but skipped a survey"
          value={s?.ignoredSurvey ?? 0}
          icon={Clock}
          tone="text-red-600"
        />
      </div>

      <Card>
        <CardHeader className="gap-3">
          <CardTitle className="text-base">Squad activity</CardTitle>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
              <TabsList>
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="online">Online</TabsTrigger>
                <TabsTrigger value="offline">Offline</TabsTrigger>
                <TabsTrigger value="ignored">Skipped surveys</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="flex items-center gap-2">
              <Input
                placeholder="Search player"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="h-9 w-40"
              />
              <Input
                type="date"
                value={date}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setDate(e.target.value)}
                className="h-9 w-[10.5rem]"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {query.isLoading ? (
            <LoadingRows />
          ) : query.error ? (
            <ErrorState message={(query.error as Error).message} />
          ) : rows.length === 0 ? (
            <EmptyState icon={WifiOff} title="No players match this filter" />
          ) : (
            <div className="flex flex-col divide-y divide-border/60">
              {rows.map((r) => (
                <PresenceItem key={r.playerId} row={r} date={date} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: typeof Wifi;
  tone: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between gap-3 p-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="mt-1 text-2xl font-bold">{value}</p>
        </div>
        <Icon className={`h-5 w-5 ${tone}`} />
      </CardContent>
    </Card>
  );
}

function PresenceItem({ row, date }: { row: PresenceRow; date: string }) {
  const meta = STATUS_META[row.status];
  const isLive = row.status === "online";
  return (
    <div className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
              isLive ? "animate-pulse bg-emerald-500" : "bg-muted-foreground/40"
            }`}
          />
          <span className="truncate font-medium">
            {row.jerseyNumber !== null && (
              <span className="mr-2 text-muted-foreground">#{row.jerseyNumber}</span>
            )}
            {row.playerName}
          </span>
          <Badge variant="outline" className={meta.className}>
            {meta.label}
          </Badge>
          {!row.profileId && (
            <Badge variant="outline" className="text-muted-foreground">
              No account linked
            </Badge>
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Last seen: {lastSeenLabel(row)}
          {row.lastPlatform ? ` · ${row.lastPlatform}` : ""}
        </p>
        <p className="text-xs text-muted-foreground">
          On {date}:{" "}
          {row.dateSignals > 0
            ? `opened the app ${row.dateSignals}× · ${timeOf(row.dateFirstAt)} → ${timeOf(row.dateLastAt)}`
            : "no app activity"}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant="outline"
          className={
            row.wellnessSubmitted
              ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
              : "bg-red-500/15 text-red-600 border-red-500/30"
          }
        >
          Wellness {row.wellnessSubmitted ? "done" : "missing"}
        </Badge>
        <Badge
          variant="outline"
          className={
            row.srpeSubmitted
              ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
              : "bg-red-500/15 text-red-600 border-red-500/30"
          }
        >
          RPE {row.srpeSubmitted ? "done" : "missing"}
        </Badge>
        {row.ignoredSurvey && (
          <Badge variant="outline" className="bg-amber-500/15 text-amber-700 border-amber-500/30">
            Was online, skipped it
          </Badge>
        )}
      </div>
    </div>
  );
}
