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

export const Route = createFileRoute("/_authenticated/squad-intelligence/player-state")({
  beforeLoad: ({ context }) =>
    guardRoute({
      queryClient: context.queryClient,
      permission: [
        "players.view",
        "players.manage",
        "wellness.view",
        "srpe.view",
      ],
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
          Combines Wellness (readiness) and sRPE (internal load) into a single
          risk classification. Uses ACWR, Monotony, and readiness-adjusted load.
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

      {squadQuery.data && <SquadOverview data={squadQuery.data} onPick={setSelectedPlayer} />}

      {selectedPlayer && (
        <PlayerDrilldown
          playerId={selectedPlayer}
          days={days}
          onClose={() => setSelectedPlayer(null)}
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
          <CardTitle className="text-base">Risk Matrix — Readiness vs ACWR</CardTitle>
          <p className="text-xs text-muted-foreground">
            Sweet spot (green): ACWR 0.8–1.3 & Readiness ≥ 65. Point size = weekly load.
          </p>
        </CardHeader>
        <CardContent>
          <RiskMatrix rows={data.rows} onPick={onPick} />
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
          <SquadTable rows={data.rows} onPick={onPick} />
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
}: {
  rows: SquadStateRow[];
  onPick: (id: string) => void;
}) {
  const data = rows
    .filter((r) => r.readiness !== null && r.acwr !== null)
    .map((r) => ({
      x: r.acwr!,
      y: r.readiness!,
      z: Math.max(200, r.weeklyLoad),
      name: r.playerName,
      id: r.playerId,
      fill: STATE_STYLES[r.state].hex,
    }));

  if (data.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-muted-foreground">
        Not enough combined Wellness + sRPE data for the matrix yet.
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
            name="Readiness"
            domain={[0, 100]}
            label={{ value: "Readiness", angle: -90, position: "insideLeft", fontSize: 11 }}
          />
          <ZAxis type="number" dataKey="z" range={[60, 400]} />
          <ReferenceArea x1={0.8} x2={1.3} y1={65} y2={100} fill="#10b981" fillOpacity={0.08} />
          <ReferenceLine x={1.5} stroke="#dc2626" strokeDasharray="3 3" />
          <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="3 3" />
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as (typeof data)[number];
              return (
                <div className="rounded-md border bg-background/95 p-2 text-xs shadow">
                  <div className="font-semibold">{p.name}</div>
                  <div>ACWR: {p.x.toFixed(2)}</div>
                  <div>Readiness: {p.y}</div>
                  <div>Weekly load: {p.z} AU</div>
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
}: {
  rows: SquadStateRow[];
  onPick: (id: string) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-left">Player</th>
            <th className="px-3 py-2 text-center">State</th>
            <th className="px-3 py-2 text-right">Readiness</th>
            <th className="px-3 py-2 text-right">ACWR</th>
            <th className="px-3 py-2 text-right">Monotony</th>
            <th className="px-3 py-2 text-right">Weekly Load</th>
            <th className="px-3 py-2 text-right">Adjusted</th>
            <th className="px-3 py-2 text-center">Data</th>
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
                      <span className="text-xs text-muted-foreground">
                        #{r.jerseyNumber}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-2 text-center">
                  <Badge className={style.className}>{style.label}</Badge>
                </td>
                <td className="px-3 py-2 text-right">
                  {r.readiness ?? "—"}
                  <span className={cn("ml-1 text-[10px]", CONFIDENCE_STYLES[r.readinessConfidence])}>
                    ●
                  </span>
                </td>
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
                <td className="px-3 py-2 text-right font-mono text-xs">{r.weeklyAdjusted}</td>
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

function ComplianceBadge({
  value,
  band,
}: {
  value: number;
  band: "green" | "amber" | "red";
}) {
  const cls =
    band === "green"
      ? "bg-emerald-500/15 text-emerald-700"
      : band === "amber"
        ? "bg-amber-500/15 text-amber-700"
        : "bg-destructive/15 text-destructive";
  return (
    <span className={cn("rounded px-1.5 py-0.5 text-[11px]", cls)}>
      {Math.round(value * 100)}%
    </span>
  );
}

/* -------------------------------------------------------------- */
/* Per-player drilldown                                           */
/* -------------------------------------------------------------- */

function PlayerDrilldown({
  playerId,
  days,
  onClose,
}: {
  playerId: string;
  days: number;
  onClose: () => void;
}) {
  const query = useQuery({
    queryKey: ["player-state", "player", playerId, days],
    queryFn: () => getPlayerState({ data: { playerId, days } }),
    staleTime: 60_000,
  });

  if (query.isLoading) return <LoadingRows rows={3} />;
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
    <PlayerDetail data={query.data} onClose={onClose} />
  );
}

function PlayerDetail({
  data,
  onClose,
}: {
  data: PlayerStateResponse;
  onClose: () => void;
}) {
  const style = STATE_STYLES[data.state];
  const timelineData = useMemo(
    () =>
      data.daily.map((d) => ({
        date: d.date.slice(5),
        load: d.imputedLoad,
        adjusted: d.adjustedLoad,
        wellness: d.imputedWellness,
        wellnessImputed: d.wellnessImputed,
        loadImputed: d.loadImputed,
      })),
    [data.daily],
  );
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
        <MetricGrid data={data} />
        <div>
          <div className="mb-1 flex items-center justify-between">
            <h4 className="text-sm font-medium">Daily Load vs Readiness</h4>
            <span className="text-[11px] text-muted-foreground">
              Bars: load (AU) · Line: readiness (0–100)
            </span>
          </div>
          <div style={{ width: "100%", height: 240 }}>
            <ResponsiveContainer>
              <ComposedChart data={timelineData} margin={{ top: 10, right: 12, bottom: 4, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="date" fontSize={10} />
                <YAxis yAxisId="load" fontSize={10} />
                <YAxis yAxisId="wellness" orientation="right" domain={[0, 100]} fontSize={10} />
                <Tooltip
                  contentStyle={{ fontSize: 11, borderRadius: 6 }}
                  labelStyle={{ fontSize: 11 }}
                />
                <Bar yAxisId="load" dataKey="load" fill="#60a5fa" opacity={0.65} />
                <Bar yAxisId="load" dataKey="adjusted" fill="#3b82f6" opacity={0.35} />
                <Line
                  yAxisId="wellness"
                  type="monotone"
                  dataKey="wellness"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 2 }}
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

function MetricGrid({ data }: { data: PlayerStateResponse }) {
  const tiles = [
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
      hint: `Wellness ${Math.round(data.compliance.wellnessRate * 100)}% · sRPE ${Math.round(data.compliance.srpeRate * 100)}%`,
      confidence: "high" as const,
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {tiles.map((t) => (
        <div
          key={t.label}
          className="rounded-md border border-border/50 bg-muted/20 p-2.5"
        >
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
            {"trend" in t && typeof t.trend === "number" && t.trend !== 0 && (
              t.trend > 0 ? (
                <TrendingUp className="h-3 w-3 text-emerald-600" />
              ) : (
                <TrendingDown className="h-3 w-3 text-destructive" />
              )
            )}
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
