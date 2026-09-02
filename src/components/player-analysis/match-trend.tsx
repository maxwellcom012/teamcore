// Match Performance Trend — one selected metric across individual matches for
// a single player. Values are the player's ACTUAL per-match figures (per 90 for
// counts, the ratio itself for percentages, total xG for the xG series); no
// match is squeezed into an arbitrary 0–100 score. An average reference line is
// drawn across the matches in scope.

import { useMemo, useState } from "react";

import type { AnalysisMatch, PlayerAnalysisDataset } from "@/lib/player-analysis";
import { buildScope, getMetric } from "@/lib/player-analysis";
import { summariseXG, type XgEvent } from "@/lib/analytics/xg";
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
  opponent: string;
  date: string;
  value: number | null;
}

/**
 * Curated trend metrics — the ones that describe match-to-match performance.
 * Everything else stays in the statistics tables rather than adding noise here.
 */
const TREND_METRICS: Array<{ id: string; label: string; unit: string; digits: number }> = [
  { id: "pass_accuracy", label: "Pass Accuracy", unit: "%", digits: 1 },
  { id: "progressive_passes", label: "Progressive Passes", unit: "/90", digits: 2 },
  { id: "defensive_actions", label: "Defensive Actions", unit: "/90", digits: 2 },
  { id: "possession_won", label: "Possession Won", unit: "/90", digits: 2 },
  { id: "xg", label: "Expected Goals (xG)", unit: "xG", digits: 2 },
  { id: "chances_created", label: "Chances Created", unit: "/90", digits: 2 },
  { id: "shots", label: "Shots", unit: "/90", digits: 2 },
  { id: "goals", label: "Goals", unit: "goals", digits: 0 },
];

const DEFAULT_METRIC = "pass_accuracy";

export function MatchTrend({ dataset, playerId, matches }: MatchTrendProps) {
  const [metricId, setMetricId] = useState<string>(DEFAULT_METRIC);
  const selection = TREND_METRICS.find((m) => m.id === metricId) ?? TREND_METRICS[0]!;

  const points = useMemo<TrendPoint[]>(() => {
    const metric = selection.id === "xg" ? null : getMetric(selection.id);
    const out: TrendPoint[] = [];
    for (const m of matches) {
      // Single-match scope reuses the shared engine so the metric definition
      // stays identical to the aggregate views.
      const scope = buildScope(dataset, { match_ids: [m.id] });
      const parts = scope.participations.filter((p) => p.player_id === playerId);
      const events = scope.events.filter(
        (e) => e.player_id === playerId && e.side !== "opponent",
      );
      if (parts.length === 0 && events.length === 0) continue;
      const minutes = parts.reduce((s, p) => s + (p.minutes_played || 0), 0);

      let value: number | null;
      if (selection.id === "xg") {
        value = summariseXG(events as unknown as XgEvent[], minutes).totalXg;
      } else if (selection.id === "goals") {
        value = metric?.compute({ playerId, events, participations: parts, minutes }) ?? null;
      } else {
        const raw = metric?.compute({ playerId, events, participations: parts, minutes }) ?? null;
        value =
          metric?.kind === "count"
            ? minutes > 0 && raw != null
              ? (raw * 90) / minutes
              : null
            : raw;
      }
      out.push({
        matchId: m.id,
        opponent: m.opponent_name ?? "Opponent",
        date: m.kickoff_at.slice(0, 10),
        value,
      });
    }
    return out;
  }, [dataset, matches, playerId, selection]);

  const nums = points.map((p) => p.value).filter((v): v is number => v != null);
  const max = nums.length > 0 ? Math.max(...nums) : 0;
  const avg = nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : null;

  const CHART_H = 96;
  const avgTop = avg != null && max > 0 ? CHART_H - (avg / max) * CHART_H : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Match Performance Trend
        </p>
        <Select value={metricId} onValueChange={setMetricId}>
          <SelectTrigger className="h-7 w-[200px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TREND_METRICS.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.label}
                {m.unit === "/90" ? " / 90" : m.unit === "%" ? " %" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {points.length === 0 ? (
        <p className="text-xs text-muted-foreground">No matches in scope for this player.</p>
      ) : (
        <>
          <div className="relative overflow-x-auto rounded-md border bg-muted/20 p-3">
            {/* Average reference line across the matches in scope. */}
            {avgTop != null && (
              <div
                className="pointer-events-none absolute inset-x-3 z-10 border-t border-dashed border-primary/60"
                style={{ top: `${avgTop + 12 + 14}px` }}
                aria-hidden
              >
                <span className="absolute right-0 -top-4 rounded bg-background/80 px-1 text-[9px] font-medium text-primary tabular-nums">
                  avg {fmt(avg, selection.digits)}
                </span>
              </div>
            )}
            <div className="flex items-end gap-1.5">
              {points.map((p) => {
                const h =
                  p.value == null || max === 0 ? 0 : Math.max(3, (p.value / max) * CHART_H);
                return (
                  <div
                    key={p.matchId}
                    className="flex min-w-[64px] flex-col items-center gap-1"
                    title={`${p.opponent} · ${p.date}: ${
                      p.value == null ? "no data" : `${fmt(p.value, selection.digits)} ${selection.unit}`
                    }`}
                  >
                    <span className="text-[10px] tabular-nums text-foreground">
                      {p.value == null ? "—" : fmt(p.value, selection.digits)}
                    </span>
                    <div
                      className="w-8 rounded-sm bg-primary/80"
                      style={{ height: `${h}px` }}
                    />
                    <span className="max-w-[72px] truncate text-[9px] text-muted-foreground">
                      {p.opponent}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="text-[10px] text-muted-foreground">
            {selection.label} ·{" "}
            {selection.unit === "/90"
              ? "per 90 minutes played in each match"
              : selection.unit === "%"
                ? "match ratio"
                : `match ${selection.unit} total`}
            . Dashed line = average across the {points.length} matches in scope.
          </p>
        </>
      )}
    </div>
  );
}
