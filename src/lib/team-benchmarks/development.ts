// Pure aggregation for the "Form & development" benchmark panel.
//
// No metric is (re)defined here: the caller passes per-match raw figures that
// already come from the shared player-analysis metric definitions. This module
// only aggregates them across a window of matches, minutes-weighted, which is
// the professional standard: totals divided by minutes played (not the mean of
// per-match rates, which would give a 15-minute cameo the same weight as a
// full match).

export type SampleKind = "count" | "percent" | "value";

export interface MatchSample {
  matchId: string;
  /** Minutes the player actually played in that match. */
  minutes: number;
  /** Raw metric figure for that match: a count for counting metrics, the ratio itself otherwise. */
  raw: number | null;
}

export interface DevelopmentPoint {
  matchId: string;
  /** Per-90 figure for counting metrics, the ratio itself otherwise. */
  value: number | null;
  minutes: number;
}

export interface DevelopmentRow {
  id: string;
  name: string;
  series: DevelopmentPoint[];
  earlier: number | null;
  recent: number | null;
  delta: number | null;
  earlierMinutes: number;
  recentMinutes: number;
  /** True when either window is below the minutes threshold — no fair comparison. */
  insufficient: boolean;
}

/** Per-match value in the same unit the tables show. */
export function sampleValue(sample: MatchSample, kind: SampleKind): number | null {
  if (sample.raw == null || !Number.isFinite(sample.raw)) return null;
  if (kind !== "count") return sample.raw;
  if (sample.minutes <= 0) return null;
  return (sample.raw * 90) / sample.minutes;
}

/**
 * Minutes-weighted aggregate for a window of matches.
 * Counting metrics: total events / (total minutes / 90).
 * Ratio metrics: minutes-weighted mean of the per-match ratios.
 */
export function aggregateWindow(samples: readonly MatchSample[], kind: SampleKind): number | null {
  const usable = samples.filter((s) => s.raw != null && Number.isFinite(s.raw) && s.minutes > 0);
  if (usable.length === 0) return null;
  const minutes = usable.reduce((sum, s) => sum + s.minutes, 0);
  if (minutes <= 0) return null;
  if (kind === "count") {
    const total = usable.reduce((sum, s) => sum + (s.raw as number), 0);
    return (total * 90) / minutes;
  }
  const weighted = usable.reduce((sum, s) => sum + (s.raw as number) * s.minutes, 0);
  return weighted / minutes;
}

export function windowMinutes(samples: readonly MatchSample[]): number {
  return samples.reduce((sum, s) => sum + (s.minutes > 0 ? s.minutes : 0), 0);
}

export interface DevelopmentInput {
  id: string;
  name: string;
  /** Samples ordered ascending by kickoff, one per match the player appeared in. */
  samples: MatchSample[];
}

/**
 * Splits every player's matches into "recent window" and "everything before",
 * then compares the two minutes-weighted aggregates.
 */
export function buildDevelopmentRows(
  players: readonly DevelopmentInput[],
  kind: SampleKind,
  window: number,
  minimumWindowMinutes: number,
): DevelopmentRow[] {
  const rows = players.map((player) => {
    const played = player.samples.filter((s) => s.minutes > 0);
    const recentSamples = played.slice(-window);
    const earlierSamples = played.slice(0, Math.max(played.length - window, 0));
    const recent = aggregateWindow(recentSamples, kind);
    const earlier = aggregateWindow(earlierSamples, kind);
    const recentMinutes = windowMinutes(recentSamples);
    const earlierMinutes = windowMinutes(earlierSamples);
    const comparable =
      recent != null && earlier != null && recentMinutes >= minimumWindowMinutes && earlierMinutes >= minimumWindowMinutes;
    return {
      id: player.id,
      name: player.name,
      series: player.samples.map((s) => ({ matchId: s.matchId, value: sampleValue(s, kind), minutes: s.minutes })),
      earlier,
      recent,
      delta: comparable ? (recent as number) - (earlier as number) : null,
      earlierMinutes,
      recentMinutes,
      insufficient: !comparable,
    } satisfies DevelopmentRow;
  });
  return rows.sort((a, b) => {
    if (a.delta == null && b.delta == null) return a.name.localeCompare(b.name);
    if (a.delta == null) return 1;
    if (b.delta == null) return -1;
    return b.delta - a.delta;
  });
}
