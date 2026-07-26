// Phase 14H — Radar Projection
//
// Pure adapters that turn Player / Team comparison results (already produced
// by their respective statistics engines) into a unified RadarInput. NO
// statistics are computed here — we only zip existing values and expose
// them keyed by axis id.

import type {
  MultiPlayerComparisonResult,
} from "@/lib/player-comparison";
import type { TeamComparisonResult } from "@/lib/team-comparison";

import type {
  RadarEntityValues,
  RadarInput,
  RadarSeries,
  RadarStat,
} from "./radar-types";

/** Player Comparison → Radar. `per` == StatisticResult.per90. */
export function radarFromPlayerComparison(
  result: MultiPlayerComparisonResult,
  playerLabels: string[],
): RadarInput {
  const stats: RadarStat[] = [];
  for (const id of result.statisticIds) {
    const row = result.rows[id];
    if (!row) continue;
    stats.push({
      id: row.id,
      label: row.label,
      category: row.category,
      unit: row.unit,
    });
  }

  const series: RadarSeries[] = result.players.map((p, i) => {
    const values: Record<string, RadarEntityValues> = {};
    for (const id of result.statisticIds) {
      const row = result.rows[id];
      if (!row) continue;
      const cell = row.cells[i];
      values[id] = {
        raw: cell ? cell.raw : null,
        per: cell ? cell.per90 : null,
      };
    }
    return {
      id: p.playerId,
      label: playerLabels[i] ?? `Player ${i + 1}`,
      values,
    };
  });

  return { stats, series, perLabel: "Per 90" };
}

/** Team Comparison → Radar. `per` == TeamStatisticResult.perMatch. */
export function radarFromTeamComparison(
  result: TeamComparisonResult,
  teamLabels: string[],
): RadarInput {
  const stats: RadarStat[] = [];
  for (const id of result.statisticIds) {
    const row = result.rows[id];
    if (!row) continue;
    stats.push({
      id: row.id,
      label: row.label,
      category: row.category,
      unit: row.unit,
    });
  }

  const series: RadarSeries[] = result.teams.map((t, i) => {
    const values: Record<string, RadarEntityValues> = {};
    for (const id of result.statisticIds) {
      const row = result.rows[id];
      if (!row) continue;
      const cell = row.cells[i];
      values[id] = {
        raw: cell ? cell.raw : null,
        per: cell ? cell.perMatch : null,
      };
    }
    return {
      id: t.teamId,
      label: teamLabels[i] ?? t.label,
      values,
    };
  });

  return { stats, series, perLabel: "Per Match" };
}

/** Per-axis maximum across every series, used only for visual scaling. */
export function radarAxisMax(
  input: RadarInput,
  statId: string,
  mode: "raw" | "per",
): number {
  let max = 0;
  for (const s of input.series) {
    const v = s.values[statId];
    if (!v) continue;
    // Match the chart's per→raw fallback so scaling stays consistent for
    // stats that only have a raw value (e.g. Participation counts).
    const n = mode === "raw" ? v.raw : v.per ?? v.raw;
    if (n == null || !Number.isFinite(n)) continue;
    if (n > max) max = n;
  }
  return max;
}

/**
 * Normalize a single value onto [0, 1] against the axis max. This is a
 * presentational transform; the raw number is never mutated.
 */
export function radarNormalize(
  value: number | null,
  axisMax: number,
): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  if (axisMax <= 0) return 0;
  const v = Math.max(0, value) / axisMax;
  return v > 1 ? 1 : v;
}

/** Discover the ordered list of unique categories in a radar input. */
export function radarCategories(input: RadarInput): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of input.stats) {
    if (!seen.has(s.category)) {
      seen.add(s.category);
      out.push(s.category);
    }
  }
  return out;
}
