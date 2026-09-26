import { useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, ReferenceLine, XAxis, YAxis } from "recharts";

import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import type { MatchLabel } from "@/components/team-profile/match-label";
import { Empty, Panel, Stat, fmt } from "@/components/team-passing/passing-primitives";
import type { DefensiveLossTrendRow, DefensiveTrendRow } from "@/lib/team-defending";

interface MatchOrder { id: string; kickoff_at?: string | null }
type MetricKey = "losses" | "danger" | "response" | "recoveries" | "conceded" | "tackles";
interface TrendRow extends DefensiveTrendRow, DefensiveLossTrendRow {}

const METRICS = [
  { key: "losses", label: "Possession losses", digits: 0, value: (r: TrendRow) => r.losses as number | null },
  { key: "danger", label: "Losses in our third", digits: 0, value: (r: TrendRow) => r.defensiveThirdLosses as number | null },
  { key: "response", label: "Recovery after loss", digits: 0, suffix: "%", value: (r: TrendRow) => r.recoveryRate },
  { key: "recoveries", label: "Ball recoveries", digits: 0, value: (r: TrendRow) => r.recoveries as number | null },
  { key: "conceded", label: "Goals conceded", digits: 0, value: (r: TrendRow) => r.conceded as number | null },
  { key: "tackles", label: "Tackle success", digits: 0, suffix: "%", value: (r: TrendRow) => r.tackleSuccess },
] as const;

const mean = (values: readonly number[]) =>
  values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

export function DefensiveBenchmarkTrend({
  actionTrends,
  lossTrends,
  matches,
  labels,
}: {
  actionTrends: readonly DefensiveTrendRow[];
  lossTrends: readonly DefensiveLossTrendRow[];
  matches: readonly MatchOrder[];
  labels: Map<string, MatchLabel>;
}) {
  const [metricKey, setMetricKey] = useState<MetricKey>("danger");
  const [showNumbers, setShowNumbers] = useState(false);
  const metric = METRICS.find((entry) => entry.key === metricKey) ?? METRICS[0];

  const rows = useMemo(() => {
    const action = new Map(actionTrends.map((row) => [row.matchId, row]));
    const loss = new Map(lossTrends.map((row) => [row.matchId, row]));
    const order = new Map(
      [...matches]
        .sort((a, b) => {
          const first = a.kickoff_at ? Date.parse(a.kickoff_at) : Number.NaN;
          const second = b.kickoff_at ? Date.parse(b.kickoff_at) : Number.NaN;
          if (Number.isFinite(first) && Number.isFinite(second)) return first - second;
          if (Number.isFinite(first)) return -1;
          if (Number.isFinite(second)) return 1;
          return 0;
        })
        .map((match, index) => [match.id, index]),
    );
    return [...new Set([...action.keys(), ...loss.keys()])]
      .map((matchId) => ({
        matchId,
        defensiveActions: action.get(matchId)?.defensiveActions ?? 0,
        recoveries: action.get(matchId)?.recoveries ?? 0,
        losses: loss.get(matchId)?.losses ?? 0,
        conceded: action.get(matchId)?.conceded ?? 0,
        tackleSuccess: action.get(matchId)?.tackleSuccess ?? null,
        defensiveThirdLosses: loss.get(matchId)?.defensiveThirdLosses ?? 0,
        recovered: loss.get(matchId)?.recovered ?? 0,
        recoveryRate: loss.get(matchId)?.recoveryRate ?? null,
      }))
      .sort((a, b) => (order.get(a.matchId) ?? 0) - (order.get(b.matchId) ?? 0));
  }, [actionTrends, lossTrends, matches]);

  const data = rows.map((row) => ({
    ...row,
    name: labels.get(row.matchId)?.name ?? "Unknown match",
    value: metric.value(row),
  }));
  const measured = data.filter((row): row is typeof row & { value: number } => row.value != null);
  const benchmark = mean(measured.map((row) => row.value));
  const recent = measured.slice(-3);
  const recentAverage = mean(recent.map((row) => row.value));
  const worst = measured.reduce<(typeof measured)[number] | null>(
    (current, row) => current == null || row.value > current.value ? row : current,
    null,
  );
  const display = (value: number | null | undefined) =>
    value == null ? "—" : `${fmt(value, metric.digits)}${"suffix" in metric ? metric.suffix ?? "" : ""}`;

  return (
    <Panel title="Defensive Benchmark Trend" source="derived" note="Each match uses the same definitions and is compared with our own benchmark in the selected scope. Matches with no measurable rate are omitted, never shown as zero.">
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {METRICS.map((entry) => (
          <Button key={entry.key} size="sm" variant={entry.key === metricKey ? "default" : "outline"} className="h-7 shrink-0 px-2.5 text-[11px]" onClick={() => setMetricKey(entry.key)}>
            {entry.label}
          </Button>
        ))}
      </div>
      {measured.length === 0 ? <Empty>No match has a measurable value for this metric.</Empty> : (
        <>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <Stat label="Team benchmark" value={display(benchmark)} hint={`${measured.length} measurable matches`} />
            <Stat label="Highest match" value={display(worst?.value)} hint={worst?.name} />
            <Stat label={`Recent form (last ${recent.length})`} value={display(recentAverage)} />
          </div>
          <ChartContainer config={{ value: { label: metric.label, color: "var(--color-chart-1)" } }} className="mt-4 h-[290px] w-full aspect-auto">
            <ComposedChart data={data} margin={{ left: 0, right: 48, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} interval={0} height={54} angle={-25} textAnchor="end" tick={{ fontSize: 10 }} />
              <YAxis tickLine={false} axisLine={false} width={38} tick={{ fontSize: 10 }} />
              <ChartTooltip content={<ChartTooltipContent labelKey="name" formatter={(value) => <span className="font-medium tabular-nums">{display(Number(value))}</span>} />} />
              {benchmark != null ? <ReferenceLine y={benchmark} stroke="var(--muted-foreground)" strokeDasharray="4 4" label={{ value: "Benchmark", position: "right", fontSize: 10, fill: "var(--muted-foreground)" }} /> : null}
              <Bar dataKey="value" fill="var(--color-value)" radius={[3, 3, 0, 0]} />
            </ComposedChart>
          </ChartContainer>
          <Button size="sm" variant="ghost" className="mt-2 h-7 px-2 text-[11px]" onClick={() => setShowNumbers((value) => !value)}>
            {showNumbers ? "Hide match numbers" : "Show match numbers"}
          </Button>
          {showNumbers ? (
            <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {data.map((row) => (
                <div key={row.matchId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border border-border/60 p-2.5 text-xs">
                  <span className="min-w-0 truncate">{row.name}</span>
                  <span className="shrink-0 font-medium tabular-nums">{display(row.value)}</span>
                </div>
              ))}
            </div>
          ) : null}
        </>
      )}
    </Panel>
  );
}