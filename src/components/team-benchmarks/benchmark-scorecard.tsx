// Coach scorecard for one player: strongest and weakest areas in plain figures,
// plus a recent-form sentence in real totals ("4 in the last 3 matches, 2 in the
// 5 before"). No percentiles, no signed differences. Presentation only — every
// number comes from the shared metric definitions.

import { useMemo, useState } from "react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { buildScope, getMetric, type AnalysisMatch, type PlayerAnalysisDataset } from "@/lib/player-analysis";
import { type BenchmarkGroup, type BenchmarkPlayer } from "@/lib/team-benchmarks";
import { coachNumber, coachText, placingText } from "./format";

/**
 * Orders the player's metrics by how he compares with the rest of the group,
 * using the same real figures the bars show (share of the group best, plus his
 * placing). This works even in a two-player group, where a percentile does not.
 */
function ranked(rows: BenchmarkPlayer[], group: BenchmarkGroup, player: BenchmarkPlayer) {
  return group.metrics
    .filter((metric) => metric.id !== "goals_minus_xg" && metric.id !== "xg_per_shot")
    .map((metric) => {
      const value = player.metrics[metric.id];
      const own = coachNumber(value);
      const numbers = rows
        .map((row) => coachNumber(row.metrics[metric.id]))
        .filter((number): number is number => number != null);
      const best = numbers.length ? Math.max(...numbers) : 0;
      const rank = own == null ? null : numbers.filter((number) => number > own).length + 1;
      return { metric, value, score: own == null || best <= 0 ? null : own / best, rank };
    })
    .filter((entry): entry is { metric: BenchmarkGroup["metrics"][number]; value: BenchmarkPlayer["metrics"][string]; score: number; rank: number } =>
      entry.score != null && entry.rank != null);
}

export function BenchmarkScorecard({
  dataset,
  matches,
  rows,
  group,
  player,
}: {
  dataset: PlayerAnalysisDataset;
  matches: AnalysisMatch[];
  rows: BenchmarkPlayer[];
  group: BenchmarkGroup;
  player: BenchmarkPlayer;
}) {
  const scored = useMemo(() => ranked(rows, group, player), [rows, group, player]);
  const strengths = [...scored].sort((a, b) => (b.percentile as number) - (a.percentile as number)).slice(0, 3);
  const weaknesses = [...scored].sort((a, b) => (a.percentile as number) - (b.percentile as number)).slice(0, 3);

  const countMetrics = group.metrics.filter(
    (metric) => metric.kind === "count" && metric.id !== "goals_minus_xg",
  );
  const [formMetricId, setFormMetricId] = useState(countMetrics[0]?.id ?? "");
  const formMetric = countMetrics.find((metric) => metric.id === formMetricId) ?? countMetrics[0];

  const form = useMemo(() => {
    if (!formMetric) return null;
    const definition = getMetric(formMetric.id);
    const ordered = [...matches].sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at));
    const played: number[] = [];
    for (const match of ordered) {
      const scope = buildScope(dataset, { match_ids: [match.id] });
      const parts = scope.participations.filter((p) => p.player_id === player.id);
      const minutes = parts.reduce((sum, p) => sum + (p.minutes_played || 0), 0);
      if (minutes <= 0) continue;
      const events = scope.events.filter((e) => e.player_id === player.id && e.side !== "opponent");
      const total = definition?.compute({ playerId: player.id, events, participations: parts, minutes }) ?? null;
      played.push(total ?? 0);
    }
    if (played.length < 2) return null;
    const window = Math.min(3, played.length - 1);
    const recent = played.slice(-window).reduce((sum, value) => sum + value, 0);
    const earlierMatches = played.length - window;
    const earlier = played.slice(0, earlierMatches).reduce((sum, value) => sum + value, 0);
    return { recent, window, earlier, earlierMatches };
  }, [dataset, matches, player.id, formMetric]);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="flex flex-col gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Best areas</div>
          {strengths.length === 0 ? (
            <p className="text-xs text-muted-foreground">Not enough recorded actions yet.</p>
          ) : (
            <ul className="mt-1 flex flex-col gap-1">
              {strengths.map((entry) => (
                <li key={entry.metric.id} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate">{entry.metric.label}</span>
                  <span className="whitespace-nowrap font-semibold tabular-nums">
                    {coachText(entry.value)}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {placingText(entry.rank, rows.length)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Needs work</div>
          {weaknesses.length === 0 ? (
            <p className="text-xs text-muted-foreground">Not enough recorded actions yet.</p>
          ) : (
            <ul className="mt-1 flex flex-col gap-1">
              {weaknesses.map((entry) => (
                <li key={entry.metric.id} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate">{entry.metric.label}</span>
                  <span className="whitespace-nowrap font-semibold tabular-nums">
                    {coachText(entry.value)}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {placingText(entry.rank, rows.length)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-md border border-border/60 bg-muted/20 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recent form</span>
          {countMetrics.length > 1 && (
            <Select value={formMetric?.id ?? ""} onValueChange={setFormMetricId}>
              <SelectTrigger className="h-8 w-[180px] text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {countMetrics.map((metric) => (
                  <SelectItem key={metric.id} value={metric.id}>{metric.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        {form == null || !formMetric ? (
          <p className="text-sm text-muted-foreground">Not enough matches played to compare form yet.</p>
        ) : (
          <p className="text-sm">
            <span className="font-semibold">{formMetric.label}:</span> {form.recent} in the last {form.window}{" "}
            {form.window === 1 ? "match" : "matches"}, {form.earlier} in the {form.earlierMatches}{" "}
            {form.earlierMatches === 1 ? "match" : "matches"} before.
          </p>
        )}
        <p className="text-[11px] text-muted-foreground">
          {Math.round(player.minutes)} minutes played in the selected matches. Few matches means the figures are a guide
          only.
        </p>
      </div>
    </div>
  );
}
