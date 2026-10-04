import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  ChevronRight,
  Info,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { IntelligenceTabs } from "@/components/layout/intelligence-tabs";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getPlayerState,
  getSquadState,
  type PlayerStateResponse,
  type SquadStateResponse,
  type SquadStateRow,
} from "@/lib/player-state/aggregator.functions";
import { guardRoute } from "@/lib/module-guard";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/player-state")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      module: "player_state",
      permission: ["player_state.view", "player_state.manage"],
    }),
  component: PlayerStatePage,
});

/* -------------------------------------------------------------- */
/* Styling                                                        */
/* -------------------------------------------------------------- */

const STATE_STYLES = {
  optimal: {
    label: "Optimal",
    className: "bg-emerald-500/15 text-emerald-700 border border-emerald-500/30",
    dot: "bg-emerald-500",
    hex: "#10b981",
  },
  caution: {
    label: "Caution",
    className: "bg-amber-500/15 text-amber-700 border border-amber-500/30",
    dot: "bg-amber-500",
    hex: "#f59e0b",
  },
  "high-risk": {
    label: "High Risk",
    className: "bg-destructive/15 text-destructive border border-destructive/30",
    dot: "bg-destructive",
    hex: "#dc2626",
  },
} as const;

const CONFIDENCE_STYLES = {
  high: "text-emerald-600",
  medium: "text-amber-600",
  low: "text-muted-foreground",
} as const;

/* -------------------------------------------------------------- */
/* Page                                                           */
/* -------------------------------------------------------------- */

function PlayerStatePage() {
  const [days, setDays] = useState<number>(28);
  const [selectedPlayer, setSelectedPlayer] = useState<string | null>(null);

  const squadQuery = useQuery({
    queryKey: ["player-state", "squad", days],
    queryFn: () => getSquadState({ data: { days } }),
    staleTime: 60_000,
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Player State"
        description="Unified readiness + training-load intelligence per Foster / Gabbett standards"
      />
      <IntelligenceTabs />

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {squadQuery.data && !squadQuery.data.wellnessActive
            ? "Wellness is off — state is computed from sRPE load only (Foster session-RPE, Gabbett ACWR, Monotony, Strain)."
            : "Combines Wellness (readiness) and sRPE (internal load) into a single risk classification. Uses ACWR, Monotony, and readiness-adjusted load."}
        </p>
        <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
          <SelectTrigger className="w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="14">Last 14 days</SelectItem>
            <SelectItem value="28">Last 28 days</SelectItem>
            <SelectItem value="60">Last 60 days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {squadQuery.isLoading && <LoadingRows rows={4} />}
      {squadQuery.isError && (
        <ErrorState
          title="Could not load player state"
          message={(squadQuery.error as Error).message}
          reset={() => squadQuery.refetch()}
        />
      )}

      {squadQuery.data && squadQuery.data.rows.length > 0 && (
        <PlayerPicker
          rows={squadQuery.data.rows}
          selected={selectedPlayer}
          onPick={setSelectedPlayer}
        />
      )}

      {selectedPlayer && (
        <PlayerDrilldown
          playerId={selectedPlayer}
          wellnessActive={squadQuery.data?.wellnessActive ?? true}
          onClose={() => setSelectedPlayer(null)}
        />
      )}

      {squadQuery.data && (
        <SquadOverview
          data={squadQuery.data}
          onPick={(id) => {
            setSelectedPlayer(id);
            if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------- */
/* Squad-level widgets                                            */
/* -------------------------------------------------------------- */

function SquadOverview({
  data,
  onPick,
}: {
  data: SquadStateResponse;
  onPick: (id: string) => void;
}) {
  if (data.rows.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="No player data yet"
        description="Player State needs Wellness or sRPE submissions in the selected window."
      />
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StateCard
          state="high-risk"
          count={data.counts.highRisk}
          total={data.rows.length}
          Icon={AlertTriangle}
        />
        <StateCard
          state="caution"
          count={data.counts.caution}
          total={data.rows.length}
          Icon={Info}
        />
        <StateCard
          state="optimal"
          count={data.counts.optimal}
          total={data.rows.length}
          Icon={ShieldCheck}
        />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {data.wellnessActive ? "Risk Matrix — Readiness vs ACWR" : "Risk Matrix — Weekly Load vs ACWR"}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {data.wellnessActive
              ? "Sweet spot (green): ACWR 0.8–1.3 & Readiness ≥ 65. Point size = weekly load."
              : "Sweet spot (green): ACWR 0.8–1.3. Red line = danger (1.5). Y = last 7 days load (AU)."}
          </p>
        </CardHeader>
        <CardContent>
          <RiskMatrix rows={data.rows} onPick={onPick} wellnessActive={data.wellnessActive} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Squad Table</CardTitle>
          <p className="text-xs text-muted-foreground">
            Sorted by risk. Click any row for full drill-down.
          </p>
        </CardHeader>
        <CardContent className="px-0">
          <SquadTable rows={data.rows} onPick={onPick} wellnessActive={data.wellnessActive} />
        </CardContent>
      </Card>
    </>
  );
}

function StateCard({
  state,
  count,
  total,
  Icon,
}: {
  state: keyof typeof STATE_STYLES;
  count: number;
  total: number;
  Icon: typeof AlertTriangle;
}) {
  const style = STATE_STYLES[state];
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={cn("rounded-md p-2", style.className)}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <div className="text-2xl font-semibold">{count}</div>
          <div className="text-xs text-muted-foreground">
            {style.label} · {pct}% of squad
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function RiskMatrix({
  rows,
  onPick,
  wellnessActive,
}: {
  rows: SquadStateRow[];
  onPick: (id: string) => void;
  wellnessActive: boolean;
}) {
  const data = rows
    .filter((r) => r.acwr !== null && (!wellnessActive || r.readiness !== null))
    .map((r) => ({
      x: r.acwr!,
      y: wellnessActive ? r.readiness! : r.weeklyLoad,
      z: Math.max(200, r.weeklyLoad),
      name: r.playerName,
      id: r.playerId,
      fill: STATE_STYLES[r.state].hex,
    }));

  if (data.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-muted-foreground">
        {wellnessActive
          ? "Not enough combined Wellness + sRPE data for the matrix yet."
          : "Not enough sRPE history (28 days) for the matrix yet."}
      </p>
    );
  }

  return (
    <div style={{ width: "100%", height: 320 }}>
      <ResponsiveContainer>
        <ScatterChart margin={{ top: 12, right: 24, bottom: 24, left: 12 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
          <XAxis
            type="number"
            dataKey="x"
            name="ACWR"
            domain={[0, 2]}
            ticks={[0, 0.5, 0.8, 1.3, 1.5, 2]}
            label={{ value: "ACWR", position: "bottom", offset: 0, fontSize: 11 }}
          />
          <YAxis
            type="number"
            dataKey="y"
            name={wellnessActive ? "Readiness" : "Weekly load"}
            domain={wellnessActive ? [0, 100] : [0, "auto"]}
            label={{
              value: wellnessActive ? "Readiness" : "Weekly load (AU)",
              angle: -90,
              position: "insideLeft",
              fontSize: 11,
            }}
          />
          <ZAxis type="number" dataKey="z" range={[60, 400]} />
          {wellnessActive ? (
            <ReferenceArea x1={0.8} x2={1.3} y1={65} y2={100} fill="#10b981" fillOpacity={0.08} />
          ) : (
            <ReferenceArea x1={0.8} x2={1.3} fill="#10b981" fillOpacity={0.08} />
          )}
          <ReferenceLine x={1.5} stroke="#dc2626" strokeDasharray="3 3" />
          {wellnessActive && <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="3 3" />}
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as (typeof data)[number];
              return (
                <div className="rounded-md border bg-background/95 p-2 text-xs shadow">
                  <div className="font-semibold">{p.name}</div>
                  <div>ACWR: {p.x.toFixed(2)}</div>
                  {wellnessActive && <div>Readiness: {p.y}</div>}
                  <div>Weekly load: {wellnessActive ? p.z : p.y} AU</div>
                </div>
              );
            }}
          />
          <Scatter
            data={data}
            fill="#10b981"
            onClick={(pt) => onPick((pt as { id: string }).id)}
            className="cursor-pointer"
          />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

function SquadTable({
  rows,
  onPick,
  wellnessActive,
}: {
  rows: SquadStateRow[];
  onPick: (id: string) => void;
  wellnessActive: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left">Player</th>
            <th className="px-3 py-2 text-center">State</th>
            {wellnessActive && <th className="px-3 py-2 text-right">Readiness</th>}
            <th className="px-3 py-2 text-right">ACWR</th>
            <th className="px-3 py-2 text-right">Monotony</th>
            <th className="px-3 py-2 text-right">Weekly Load</th>
            {wellnessActive && <th className="px-3 py-2 text-right">Adjusted</th>}
            <th className="px-3 py-2 text-center">{wellnessActive ? "Data" : "sRPE answered"}</th>
            <th className="w-8" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const style = STATE_STYLES[r.state];
            return (
              <tr
                key={r.playerId}
                className="cursor-pointer border-t border-border/40 hover:bg-muted/30"
                onClick={() => onPick(r.playerId)}
              >
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className={cn("h-2 w-2 rounded-full", style.dot)} />
                    <span className="font-medium">{r.playerName}</span>
                    {r.jerseyNumber !== null && (
                      <span className="text-xs text-muted-foreground">#{r.jerseyNumber}</span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-2 text-center">
                  <Badge className={style.className}>{style.label}</Badge>
                </td>
                {wellnessActive && (
                  <td className="px-3 py-2 text-right">
                    {r.readiness ?? "—"}
                    <span
                      className={cn("ml-1 text-[10px]", CONFIDENCE_STYLES[r.readinessConfidence])}
                    >
                      ●
                    </span>
                  </td>
                )}
                <td className="px-3 py-2 text-right font-mono text-xs">
                  {r.acwr === null ? "—" : r.acwr.toFixed(2)}
                </td>
                <td className="px-3 py-2 text-right font-mono text-xs">
                  {r.monotony === null ? "—" : r.monotony.toFixed(2)}
                </td>
                <td className="px-3 py-2 text-right font-mono text-xs">
                  {r.weeklyLoad}
                  <span className={cn("ml-1 text-[10px]", CONFIDENCE_STYLES[r.loadConfidence])}>
                    ●
                  </span>
                </td>
                {wellnessActive && (
                  <td className="px-3 py-2 text-right font-mono text-xs">{r.weeklyAdjusted}</td>
                )}
                <td className="px-3 py-2 text-center text-xs">
                  <ComplianceBadge value={r.compliance} band={r.complianceBand} />
                </td>
                <td className="px-3 py-2 text-right">
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="border-t border-border/40 px-3 py-2 text-[11px] text-muted-foreground">
        <span className="text-emerald-600">●</span> high confidence ·{" "}
        <span className="text-amber-600">●</span> medium ·{" "}
        <span className="text-muted-foreground">●</span> low (data gaps)
      </div>
    </div>
  );
}

function ComplianceBadge({ value, band }: { value: number; band: "green" | "amber" | "red" }) {
  const cls =
    band === "green"
      ? "bg-emerald-500/15 text-emerald-700"
      : band === "amber"
        ? "bg-amber-500/15 text-amber-700"
        : "bg-destructive/15 text-destructive";
  return (
    <span className={cn("rounded px-1.5 py-0.5 text-[11px]", cls)}>{Math.round(value * 100)}%</span>
  );
}

/* -------------------------------------------------------------- */
/* Per-player drilldown                                           */
/* -------------------------------------------------------------- */

// One 60-day fetch per player; range pills slice it client-side for instant switching.
const DETAIL_FETCH_DAYS = 60;
const RANGES = [7, 14, 21, 28, 60] as const;

function PlayerPicker({
  rows,
  selected,
  onPick,
}: {
  rows: SquadStateRow[];
  selected: string | null;
  onPick: (id: string) => void;
}) {
  const sorted = useMemo(
    () => [...rows].sort((a, b) => (a.jerseyNumber ?? 999) - (b.jerseyNumber ?? 999)),
    [rows],
  );
  return (
    <Card>
      <CardContent className="p-3">
        <div className="mb-2 text-xs font-medium text-muted-foreground">
          Pick a player to see his load & ACWR graph
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {sorted.map((r) => {
            const active = r.playerId === selected;
            return (
              <button
                key={r.playerId}
                type="button"
                onClick={() => onPick(r.playerId)}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-muted",
                )}
              >
                <span className={cn("h-2 w-2 rounded-full", STATE_STYLES[r.state].dot)} />
                {r.jerseyNumber !== null && <span className="tabular-nums opacity-70">#{r.jerseyNumber}</span>}
                <span className="max-w-[120px] truncate font-medium">{r.playerName}</span>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function PlayerDrilldown({
  playerId,
  wellnessActive,
  onClose,
}: {
  playerId: string;
  wellnessActive: boolean;
  onClose: () => void;
}) {
  const query = useQuery({
    queryKey: ["player-state", "player", playerId, DETAIL_FETCH_DAYS],
    queryFn: () => getPlayerState({ data: { playerId, days: DETAIL_FETCH_DAYS } }),
    placeholderData: (prev) => prev,
    staleTime: 60_000,
  });

  if (query.isLoading && !query.data) return <LoadingRows rows={3} />;
  if (query.isError)
    return (
      <ErrorState
        title="Could not load player detail"
        message={(query.error as Error).message}
        reset={() => query.refetch()}
      />
    );
  if (!query.data) return null;

  return (
    <PlayerDetail
      data={query.data}
      wellnessActive={wellnessActive && query.data.wellnessActive}
      onClose={onClose}
    />
  );
}

function PlayerDetail({
  data,
  wellnessActive,
  onClose,
}: {
  data: PlayerStateResponse;
  wellnessActive: boolean;
  onClose: () => void;
}) {
  const style = STATE_STYLES[data.state];
  const [range, setRange] = useState<number>(28);
  const [showTeam, setShowTeam] = useState(true);
  const timelineData = useMemo(() => {
    const acwrByDate = new Map(data.acwrSeries.map((a) => [a.date, a.acwr]));
    return data.daily.slice(-range).map((d) => ({
      date: d.date.slice(5),
      load: d.srpeSubmitted ? d.load : null,
      imputed: d.loadImputed ? d.imputedLoad : null,
      team: data.teamMeanLoadByDate[d.date] ?? null,
      acwr: acwrByDate.get(d.date) ?? null,
      wellness: d.wellness,
    }));
  }, [data, range]);
  const rangeStats = useMemo(() => {
    const slice = data.daily.slice(-range);
    const total = slice.reduce((s, d) => s + d.imputedLoad, 0);
    const sessions = slice.filter((d) => d.srpeSubmitted).length;
    const expected = slice.filter((d) => d.sessionExpected).length;
    const answered = slice.filter((d) => d.sessionExpected && d.srpeSubmitted).length;
    return { total: Math.round(total), sessions, expected, answered };
  }, [data.daily, range]);
  const weeklyData = data.load.weeklyStrainSeries.map((w) => ({
    week: w.weekStart.slice(5),
    strain: w.strain ?? 0,
  }));

  return (
    <Card className="border-2 border-primary/40">
      <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Badge className={style.className}>{style.label}</Badge>
            <CardTitle className="text-base">{data.playerName}</CardTitle>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{data.reasons[0]}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/players/$id/intelligence" params={{ id: data.playerId }}>
              Full profile
            </Link>
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <MetricGrid data={data} wellnessActive={wellnessActive} />
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-medium">Daily Load & ACWR</h4>
            <div className="flex flex-wrap items-center gap-1">
              {RANGES.map((r) => (
                <Button
                  key={r}
                  size="sm"
                  variant={range === r ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setRange(r)}
                >
                  {r}d
                </Button>
              ))}
              <Button
                size="sm"
                variant={showTeam ? "secondary" : "ghost"}
                className="h-7 px-2.5 text-xs"
                onClick={() => setShowTeam((v) => !v)}
              >
                Team avg
              </Button>
            </div>
          </div>
          <p className="mb-1 text-[11px] text-muted-foreground">
            Last {range} days: {rangeStats.total} AU · {rangeStats.sessions} sessions answered
            {rangeStats.expected > 0 &&
              ` · sRPE ${rangeStats.answered}/${rangeStats.expected} attended sessions`}
            . Bars = daily load (AU), faded bars = missed answer filled with team mean, line =
            ACWR (green band 0.8–1.3, red line 1.5).
          </p>
          <div style={{ width: "100%", height: 260 }}>
            <ResponsiveContainer>
              <ComposedChart
                data={timelineData}
                margin={{ top: 10, right: 4, bottom: 4, left: -12 }}
              >
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="date" fontSize={10} minTickGap={8} />
                <YAxis yAxisId="load" fontSize={10} />
                <YAxis
                  yAxisId="acwr"
                  orientation="right"
                  domain={[0, 2]}
                  ticks={[0, 0.8, 1.3, 1.5, 2]}
                  fontSize={10}
                />
                <ReferenceArea
                  yAxisId="acwr"
                  y1={0.8}
                  y2={1.3}
                  fill="#10b981"
                  fillOpacity={0.1}
                />
                <ReferenceLine yAxisId="acwr" y={1.5} stroke="#dc2626" strokeDasharray="4 3" />
                <Tooltip
                  contentStyle={{ fontSize: 11, borderRadius: 6 }}
                  labelStyle={{ fontSize: 11 }}
                  formatter={(v: unknown, name: string) => {
                    if (v === null || v === undefined) return ["—", name];
                    if (name === "ACWR") return [Number(v).toFixed(2), name];
                    return [`${v} AU`, name];
                  }}
                />
                <Bar yAxisId="load" dataKey="load" name="Load" stackId="l" fill="#3b82f6" opacity={0.8} />
                <Bar
                  yAxisId="load"
                  dataKey="imputed"
                  name="Filled (team mean)"
                  stackId="l"
                  fill="#3b82f6"
                  opacity={0.3}
                />
                {showTeam && (
                  <Line
                    yAxisId="load"
                    type="monotone"
                    dataKey="team"
                    name="Team avg"
                    stroke="#94a3b8"
                    strokeDasharray="4 3"
                    strokeWidth={1.5}
                    dot={false}
                    connectNulls
                  />
                )}
                <Line
                  yAxisId="acwr"
                  type="monotone"
                  dataKey="acwr"
                  name="ACWR"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={false}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {weeklyData.length > 0 && (
          <div>
            <div className="mb-1 flex items-center justify-between">
              <h4 className="text-sm font-medium">Weekly Strain (Load × Monotony)</h4>
              <span className="text-[11px] text-muted-foreground">
                Rising strain = fatigue accumulation risk
              </span>
            </div>
            <div style={{ width: "100%", height: 160 }}>
              <ResponsiveContainer>
                <AreaChart data={weeklyData} margin={{ top: 6, right: 12, bottom: 4, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="week" fontSize={10} />
                  <YAxis fontSize={10} />
                  <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
                  <Area
                    type="monotone"
                    dataKey="strain"
                    stroke="#f59e0b"
                    fill="#f59e0b"
                    fillOpacity={0.25}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function MetricGrid({
  data,
  wellnessActive,
}: {
  data: PlayerStateResponse;
  wellnessActive: boolean;
}) {
  const allTiles = [
    {
      label: "Readiness",
      value: data.readiness.score ?? "—",
      hint:
        data.readiness.score === null
          ? "No wellness data"
          : `${data.readiness.trend > 0 ? "+" : ""}${data.readiness.trend} vs prior week`,
      trend: data.readiness.trend,
      confidence: data.readiness.confidence,
    },
    {
      label: "ACWR",
      value: data.load.acwr === null ? "—" : data.load.acwr.toFixed(2),
      hint: acwrHint(data.load.acwr),
      confidence: data.load.confidence,
    },
    {
      label: "Monotony",
      value: data.load.monotony === null ? "—" : data.load.monotony.toFixed(2),
      hint: (data.load.monotony ?? 0) > 2 ? "Above safe threshold" : "Within range",
      confidence: data.load.confidence,
    },
    {
      label: "Weekly Strain",
      value: data.load.strain ?? "—",
      hint: `Acute 7d load: ${data.load.acute7d} AU`,
      confidence: data.load.confidence,
    },
    {
      label: "Adjusted Load",
      value: data.adjusted.weeklyAdjusted,
      hint: "Readiness-corrected weekly AU",
      confidence: data.adjusted.confidence,
    },
    {
      label: "Compliance",
      value: `${Math.round(data.compliance.overall * 100)}%`,
      hint: wellnessActive
        ? `Wellness ${Math.round(data.compliance.wellnessRate * 100)}% · sRPE ${Math.round(data.compliance.srpeRate * 100)}%`
        : "sRPE answers on attended sessions",
      confidence: "high" as const,
    },
  ];
  const tiles = wellnessActive
    ? allTiles
    : allTiles.filter((t) => t.label !== "Readiness" && t.label !== "Adjusted Load");
  return (
    <div className={cn("grid grid-cols-2 gap-2 sm:grid-cols-3", wellnessActive ? "lg:grid-cols-6" : "lg:grid-cols-4")}>
      {tiles.map((t) => (
        <div key={t.label} className="rounded-md border border-border/50 bg-muted/20 p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {t.label}
            </span>
            <span
              className={cn(
                "text-[10px]",
                CONFIDENCE_STYLES[t.confidence as keyof typeof CONFIDENCE_STYLES],
              )}
            >
              ●
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-lg font-semibold">{t.value}</span>
            {"trend" in t &&
              typeof t.trend === "number" &&
              t.trend !== 0 &&
              (t.trend > 0 ? (
                <TrendingUp className="h-3 w-3 text-emerald-600" />
              ) : (
                <TrendingDown className="h-3 w-3 text-destructive" />
              ))}
          </div>
          <p className="mt-0.5 text-[10px] text-muted-foreground">{t.hint}</p>
        </div>
      ))}
    </div>
  );
}

function acwrHint(acwr: number | null): string {
  if (acwr === null) return "Not enough load data";
  if (acwr > 1.5) return "Danger zone (>1.5)";
  if (acwr >= 1.3) return "Caution zone (1.3–1.5)";
  if (acwr >= 0.8) return "Sweet spot (0.8–1.3)";
  return "Undertraining (<0.8)";
}
