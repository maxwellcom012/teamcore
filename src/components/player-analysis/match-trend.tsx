// Match Performance Trend — one selected metric across individual matches
// for a single player (per spec §11). Values are computed per match by the
// analysis engine, so they respond to the same filters as everything else.

import { useMemo, useState } from "react";

import type { AnalysisMatch, MetricValue, PlayerAnalysisDataset } from "@/lib/player-analysis";
import { buildScope, getMetric, METRICS } from "@/lib/player-analysis";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fmt } from "./metric-format";

export interface MatchTrendProps {
  dataset: PlayerAnalysisDataset;
  playerId: string;
  /** Matches in the current filtered scope, ascending by kickoff. */
  matches: AnalysisMatch[];
}

interface TrendPoint {
  matchId: string;
  label: string;
  value: number | null;
}

const DEFAULT_METRIC = "pass_accuracy";

export function MatchTrend({ dataset, playerId, matches }: MatchTrendProps) {
  const [metricId, setMetricId] = useState<string>(DEFAULT_METRIC);

  const metric = getMetric(metricId) ?? getMetric(DEFAULT_METRIC)!;

  const points = useMemo<TrendPoint[]>(() => {
    const out: TrendPoint[] = [];
    for (const m of matches) {
      // Scope restricted to this single match reuses the shared engine so
      // the metric definition stays identical to the aggregate views.
      const scope = buildScope(dataset, { match_ids: [m.id] });
      const parts = scope.participations.filter((p) => p.player_id === playerId);
      if (parts.length === 0) continue;
      const minutes = parts.reduce((s, p) => s + (p.minutes_played || 0), 0);
      const events = scope.events.filter(
        (e) => e.player_id === playerId && e.side !== "opponent",
      );
      // eslint-disable-next-line no-console
      console.log("TRENDDBG", m.id, {sm:scope.matches.length, se:scope.events.length, parts:parts.length, ev:events.length, sample:scope.events.slice(0,2)});
      const raw = metric.compute({ playerId, events, participations: parts, minutes });
      const value: MetricValue["raw"] = raw;
      out.push({
        matchId: m.id,
        label: `vs ${m.opponent_name ?? "Opponent"} · ${m.kickoff_at.slice(0, 10)}`,
        value:
          metric.kind === "count"
            ? minutes > 0 && raw != null
              ? (raw * 90) / minutes
              : null
            : value,
      });
    }
    return out;
  }, [dataset, matches, playerId, metric]);

  const nums = points.map((p) => p.value).filter((v): v is number => v != null);
  const max = nums.length > 0 ? Math.max(...nums) : 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Match Performance Trend
        </p>
        <Select value={metricId} onValueChange={setMetricId}>
          <SelectTrigger className="h-7 w-[190px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {METRICS.filter((m) => m.id !== "minutes_played" && m.id !== "matches_played").map(
              (m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.label}
                  {m.kind === "count" ? " /90" : m.kind === "percent" ? " %" : ""}
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>
      </div>

      {points.length === 0 ? (
        <p className="text-xs text-muted-foreground">No matches in scope for this player.</p>
      ) : (
        <div className="flex items-end gap-1.5 overflow-x-auto rounded-md border bg-muted/20 p-3">
          {points.map((p) => {
            const h = p.value == null || max === 0 ? 0 : Math.max(4, (p.value / max) * 96);
            return (
              <div
                key={p.matchId}
                className="flex min-w-[64px] flex-col items-center gap-1"
                title={`${p.label}: ${p.value == null ? "no data" : fmt(p.value, 2)}`}
              >
                <span className="text-[10px] tabular-nums text-foreground">
                  {p.value == null ? "—" : fmt(p.value, metric.kind === "percent" ? 0 : 1)}
                </span>
                <div
                  className="w-8 rounded-sm bg-primary/80"
                  style={{ height: `${h}px` }}
                />
                <span className="max-w-[72px] truncate text-[9px] text-muted-foreground">
                  {p.label.split("·")[1]?.trim() ?? p.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
