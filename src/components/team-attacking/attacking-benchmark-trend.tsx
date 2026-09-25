// Team Profile → In Possession → Attacking → Attacking Benchmark Trend.
//
// Read-only presentation. Every value arrives already computed in
// @/lib/team-attacking (per-match trend rows). Nothing is estimated here:
// the benchmark line is the plain mean of the tagged matches in scope, and a
// match with no measurable value for the selected metric is reported as
// untagged instead of being drawn as zero.

import { useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Button } from "@/components/ui/button";
import type { AttackingTrendRow } from "@/lib/team-attacking";
import type { MatchLabel } from "@/components/team-profile/match-label";
import { Empty, Panel, Stat, fmt } from "@/components/team-passing/passing-primitives";

interface MatchOrder {
  id: string;
  kickoff_at?: string | null;
}

type MetricKey = "xg" | "shots" | "boxTouches" | "xgPerShot" | "creation";

interface MetricDef {
  key: MetricKey;
  label: string;
  short: string;
  digits: number;
  note: string;
  value: (r: AttackingTrendRow) => number | null;
  /** Second series drawn as a line marker over the bars, when meaningful. */
  overlay?: { key: string; label: string; value: (r: AttackingTrendRow) => number | null };
}

const METRICS: readonly MetricDef[] = [
  {
    key: "xg",
    label: "xG vs Goals",
    short: "xG",
    digits: 2,
    note: "Chance quality created per match, with the goals actually scored drawn on top.",
    value: (r) => r.xg,
    overlay: { key: "goals", label: "Goals", value: (r) => r.goals },
  },
  {
    key: "shots",
    label: "Shots & Accuracy",
    short: "Shots",
    digits: 0,
    note: "Shot attempts per match, with the shots on target drawn on top.",
    value: (r) => r.shots,
    overlay: { key: "onTarget", label: "On target", value: (r) => r.shotsOnTarget },
  },
  {
    key: "boxTouches",
    label: "Box Touches",
    short: "Box touches",
    digits: 0,
    note: "Tagged ball actions inside the opponent penalty area per match.",
    value: (r) => r.boxTouches,
  },
  {
    key: "xgPerShot",
    label: "Shot Quality",
    short: "xG / shot",
    digits: 3,
    note: "Average value of a shot per match — higher means better shooting positions.",
    value: (r) => r.xgPerShot,
  },
  {
    key: "creation",
    label: "Chance Creation",
    short: "Creation attempts",
    digits: 0,
    note: "Tagged key passes, through balls and crosses attempted per match.",
    value: (r) => r.creationAttempts,
  },
];

const mean = (values: readonly number[]): number | null =>
  values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;

export function AttackingBenchmarkTrend({
  trends,
  matches,
  labels,
}: {
  trends: readonly AttackingTrendRow[];
  matches: readonly MatchOrder[];
  labels: Map<string, MatchLabel>;
}) {
  const [metricKey, setMetricKey] = useState<MetricKey>("xg");
  const [showTable, setShowTable] = useState(false);

  const metric = METRICS.find((m) => m.key === metricKey) ?? METRICS[0]!;

  const ordered = useMemo(() => {
    const order = new Map(matches.map((m, i) => [m.id, { i, at: m.kickoff_at ?? null }]));
    return [...trends].sort((a, b) => {
      const ma = order.get(a.matchId);
      const mb = order.get(b.matchId);
      const ta = ma?.at ? Date.parse(ma.at) : Number.NaN;
      const tb = mb?.at ? Date.parse(mb.at) : Number.NaN;
      if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta - tb;
      return (ma?.i ?? 0) - (mb?.i ?? 0);
    });
  }, [trends, matches]);

  const data = useMemo(
    () =>
      ordered.map((r) => {
        const l = labels.get(r.matchId);
        return {
          matchId: r.matchId,
          name: l?.name ?? "Unknown match",
          date: l?.date ?? "",
          score: l?.score ?? "",
          value: metric.value(r),
          overlay: metric.overlay ? metric.overlay.value(r) : null,
        };
      }),
    [ordered, labels, metric],
  );

  const measured = data.filter((d) => d.value != null) as (typeof data[number] & {
    value: number;
  })[];
  const benchmark = mean(measured.map((d) => d.value));
  const best = measured.reduce<typeof measured[number] | null>(
    (acc, d) => (acc == null || d.value > acc.value ? d : acc),
    null,
  );
  const recent = measured.slice(-3);
  const recentAvg = mean(recent.map((d) => d.value));
  const delta = recentAvg != null && benchmark != null ? recentAvg - benchmark : null;

  const chartConfig = {
    value: { label: metric.short, color: "var(--color-chart-1)" },
    overlay: { label: metric.overlay?.label ?? "", color: "var(--color-chart-4)" },
  };

  return (
    <Panel
      title="Attacking Benchmark Trend"
      source="derived"
      note="Each match against our own average for the matches in scope. An untagged match is left out, never drawn as zero."
    >
      {/* metric selector */}
      <div className="-mx-1 flex flex-wrap gap-1.5 overflow-x-auto pb-1">
        {METRICS.map((m) => (
          <Button
            key={m.key}
            size="sm"
            variant={m.key === metricKey ? "default" : "outline"}
            className="h-7 shrink-0 px-2.5 text-[11px]"
            onClick={() => setMetricKey(m.key)}
          >
            {m.label}
          </Button>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">{metric.note}</p>

      {measured.length === 0 ? (
        <Empty>No match in the selected scope has this tagged.</Empty>
      ) : (
        <>
          {/* benchmark cards */}
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <Stat
              label="Team benchmark"
              value={fmt(benchmark, metric.digits)}
              hint={`Average across ${measured.length} tagged match${measured.length === 1 ? "" : "es"}`}
            />
            <Stat
              label="Best match"
              value={fmt(best?.value ?? null, metric.digits)}
              hint={best ? `${best.name}${best.date ? ` · ${best.date}` : ""}` : undefined}
            />
            <Stat
              label={`Recent form (last ${recent.length})`}
              value={fmt(recentAvg, metric.digits)}
              hint={
                delta == null
                  ? undefined
                  : `${delta >= 0 ? "+" : "−"}${fmt(Math.abs(delta), metric.digits)} vs benchmark`
              }
            />
          </div>

          {/* trend chart */}
          <ChartContainer config={chartConfig} className="mt-4 h-[300px] w-full aspect-auto">
            <ComposedChart data={data} margin={{ left: 4, right: 56, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="name"
                tickLine={false}
                axisLine={false}
                interval={0}
                height={52}
                angle={-25}
                textAnchor="end"
                tick={{ fontSize: 10 }}
              />
              <YAxis tickLine={false} axisLine={false} width={40} tick={{ fontSize: 10 }} />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelKey="name"
                    formatter={(v, n) => (
                      <span className="flex w-full justify-between gap-3">
                        <span className="text-muted-foreground">
                          {n === "overlay" ? (metric.overlay?.label ?? "") : metric.short}
                        </span>
                        <span className="font-medium tabular-nums">
                          {fmt(Number(v), metric.digits)}
                        </span>
                      </span>
                    )}
                  />
                }
              />
              {benchmark != null ? (
                <ReferenceLine
                  y={benchmark}
                  stroke="var(--color-muted-foreground)"
                  strokeDasharray="4 4"
                  label={{
                    value: "Benchmark",
                    position: "right",
                    fontSize: 10,
                    fill: "var(--color-muted-foreground)",
                  }}
                />
              ) : null}
              <Bar dataKey="value" name={metric.short} fill="var(--color-value)" radius={[3, 3, 0, 0]} />
              {metric.overlay ? (
                <Line
                  type="monotone"
                  dataKey="overlay"
                  name={metric.overlay.label}
                  stroke="var(--color-overlay)"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
              ) : null}
            </ComposedChart>
          </ChartContainer>

          {/* numbers */}
          <div className="mt-3">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-[11px]"
              onClick={() => setShowTable((v) => !v)}
            >
              {showTable ? "Hide match numbers" : "Show match numbers"}
            </Button>
          </div>
          {showTable ? (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="py-1 text-left">Match</th>
                    <th className="py-1 text-right">Shots</th>
                    <th className="py-1 text-right">On target</th>
                    <th className="py-1 text-right">Goals</th>
                    <th className="py-1 text-right">xG</th>
                    <th className="py-1 text-right">xG / shot</th>
                    <th className="py-1 text-right">Box touches</th>
                    <th className="py-1 text-right">Creation</th>
                  </tr>
                </thead>
                <tbody>
                  {ordered.map((r) => {
                    const l = labels.get(r.matchId);
                    return (
                      <tr key={r.matchId} className="border-t border-border/50">
                        <td className="py-1.5">
                          <span className="font-medium text-foreground">
                            {l?.name ?? "Unknown match"}
                          </span>
                          {l?.score ? (
                            <span className="ml-1.5 tabular-nums text-muted-foreground">
                              {l.score}
                            </span>
                          ) : null}
                          {l?.date ? (
                            <span className="block text-[11px] text-muted-foreground">{l.date}</span>
                          ) : null}
                        </td>
                        <td className="py-1.5 text-right tabular-nums">{r.shots}</td>
                        <td className="py-1.5 text-right tabular-nums">{r.shotsOnTarget}</td>
                        <td className="py-1.5 text-right tabular-nums">{r.goals}</td>
                        <td className="py-1.5 text-right tabular-nums">{fmt(r.xg, 2)}</td>
                        <td className="py-1.5 text-right tabular-nums">{fmt(r.xgPerShot, 3)}</td>
                        <td className="py-1.5 text-right tabular-nums">{r.boxTouches}</td>
                        <td className="py-1.5 text-right tabular-nums">{r.creationAttempts}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      )}
    </Panel>
  );
}
