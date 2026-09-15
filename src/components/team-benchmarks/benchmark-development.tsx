// Form & development — is each player of this position group improving or
// declining? Per-match figures come from the shared player-analysis metric
// definitions (same approach as the individual Match Performance Trend), and are
// aggregated minutes-weighted by buildDevelopmentRows.

import { useMemo, useState } from "react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { summariseXG, type XgEvent } from "@/lib/analytics/xg";
import { buildScope, getMetric, type AnalysisMatch, type PlayerAnalysisDataset } from "@/lib/player-analysis";
import {
  buildDevelopmentRows,
  type BenchmarkGroup,
  type BenchmarkPlayer,
  type DevelopmentInput,
  type MatchSample,
  type SampleKind,
} from "@/lib/team-benchmarks";
import { formatValue } from "./format";

const WINDOWS = [3, 5];

export function BenchmarkDevelopment({
  dataset,
  matches,
  rows,
  group,
  selectedId,
  onSelect,
}: {
  dataset: PlayerAnalysisDataset;
  matches: AnalysisMatch[];
  rows: BenchmarkPlayer[];
  group: BenchmarkGroup;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  // Ratio-of-ratio metrics have no fair per-match form value, so they stay out.
  const options = group.metrics.filter((metric) => metric.id !== "xg_per_shot");
  const [metricId, setMetricId] = useState(options[0]?.id ?? "");
  const [window, setWindow] = useState(3);
  const metric = options.find((item) => item.id === metricId) ?? options[0];
  // Goals − xG is a per-match total, so it aggregates per 90 like a count.
  const kind: SampleKind = metric?.id === "goals_minus_xg" ? "count" : ((metric?.kind ?? "value") as SampleKind);

  const ordered = useMemo(
    () => [...matches].sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at)),
    [matches],
  );

  const development = useMemo(() => {
    if (!metric) return [];
    const derivedIds = ["xg", "goals_minus_xg", "goal_contributions"];
    const definition = derivedIds.includes(metric.id) ? null : getMetric(metric.id);
    const goalsMetric = getMetric("goals");
    const assistsMetric = getMetric("assists");
    const inputs: DevelopmentInput[] = rows.map((row) => ({ id: row.id, name: row.name, samples: [] as MatchSample[] }));
    const byId = new Map(inputs.map((input) => [input.id, input]));
    for (const match of ordered) {
      const scope = buildScope(dataset, { match_ids: [match.id] });
      for (const input of inputs) {
        const parts = scope.participations.filter((p) => p.player_id === input.id);
        const events = scope.events.filter((e) => e.player_id === input.id && e.side !== "opponent");
        if (parts.length === 0 && events.length === 0) continue;
        const minutes = parts.reduce((sum, p) => sum + (p.minutes_played || 0), 0);
        const ctx = { playerId: input.id, events, participations: parts, minutes };
        const goals = goalsMetric?.compute(ctx) ?? null;
        let raw: number | null;
        if (metric.id === "xg") {
          raw = summariseXG(events as unknown as XgEvent[], minutes).totalXg;
        } else if (metric.id === "goals_minus_xg") {
          raw = goals == null ? null : goals - summariseXG(events as unknown as XgEvent[], minutes).totalXg;
        } else if (metric.id === "goal_contributions") {
          const assists = assistsMetric?.compute(ctx) ?? null;
          raw = (goals ?? 0) + (assists ?? 0);
        } else {
          raw = definition?.compute(ctx) ?? null;
        }
        byId.get(input.id)?.samples.push({ matchId: match.id, minutes, raw });
      }
    }
    return buildDevelopmentRows(inputs, kind, window, 45);
  }, [dataset, ordered, rows, metric, kind, window]);


  const unit = rows[0]?.metrics[metric?.id ?? ""]?.unit;
  const numbers = development.flatMap((row) => [row.earlier, row.recent]).filter((v): v is number => v != null);
  const max = numbers.length ? Math.max(...numbers) : 0;
  const min = numbers.length ? Math.min(0, Math.min(...numbers)) : 0;
  const span = max - min;
  const pct = (value: number) => (span > 0 ? ((value - min) / span) * 100 : 50);
  const show = (value: number | null) => `${formatValue(value, kind, unit)}${kind === "count" ? "" : ""}`;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        <Select value={metric?.id ?? ""} onValueChange={setMetricId}>
          <SelectTrigger className="col-span-2 h-8 w-full text-xs sm:w-[220px]"><SelectValue /></SelectTrigger>
          <SelectContent>{options.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={String(window)} onValueChange={(value) => setWindow(Number(value))}>
          <SelectTrigger className="h-8 w-full text-xs sm:w-[170px]"><SelectValue /></SelectTrigger>
          <SelectContent>{WINDOWS.map((value) => <SelectItem key={value} value={String(value)}>Last {value} matches</SelectItem>)}</SelectContent>
        </Select>
        <span className="col-span-2 text-xs text-muted-foreground">
          Compares the last {window} matches against everything before them{kind === "count" ? ", per 90 minutes" : ""}.
        </span>
      </div>

      {development.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Not tagged</p>
      ) : (
        <div className="flex flex-col gap-1">
          {development.map((row) => {
            const rising = row.delta != null && row.delta > 0;
            const selected = row.id === selectedId;
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => onSelect(row.id)}
                className={`grid grid-cols-[130px_1fr_92px] items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-muted/50 ${selected ? "bg-muted/60" : ""}`}
              >
                <span className="truncate text-xs font-medium" title={row.name}>{row.name}</span>
                <span className="relative block h-6">
                  <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" aria-hidden />
                  {row.earlier != null && row.recent != null && !row.insufficient && (
                    <span
                      className={`absolute top-1/2 h-1 -translate-y-1/2 rounded-full ${rising ? "bg-emerald-500" : "bg-rose-500"}`}
                      style={{
                        left: `${Math.min(pct(row.earlier), pct(row.recent))}%`,
                        width: `${Math.abs(pct(row.recent) - pct(row.earlier))}%`,
                      }}
                      aria-hidden
                    />
                  )}
                  {row.earlier != null && (
                    <span
                      className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-muted-foreground bg-background"
                      style={{ left: `${pct(row.earlier)}%` }}
                      title={`Earlier: ${show(row.earlier)} (${Math.round(row.earlierMinutes)} min)`}
                    />
                  )}
                  {row.recent != null && (
                    <span
                      className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${row.insufficient ? "bg-muted-foreground" : rising ? "bg-emerald-500" : "bg-rose-500"}`}
                      style={{ left: `${pct(row.recent)}%` }}
                      title={`Last ${window} matches: ${show(row.recent)} (${Math.round(row.recentMinutes)} min)`}
                    />
                  )}
                </span>
                <span className="text-right text-xs tabular-nums">
                  {row.insufficient ? (
                    <span className="text-[10px] text-muted-foreground">Not enough minutes</span>
                  ) : (
                    <span className={rising ? "text-emerald-500" : "text-rose-500"}>
                      {rising ? "+" : "−"}{formatValue(Math.abs(row.delta as number), kind, unit)}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border border-muted-foreground bg-background" /> Earlier matches</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-emerald-500" /> Improved</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-rose-500" /> Declined</span>
        <span>Both windows need at least 45 minutes for a fair comparison.</span>
      </div>
    </div>
  );
}
