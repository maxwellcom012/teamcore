// Player match-rating calculators for the Player Statistics Engine.
//
// Every per-match rating comes from the canonical `matchRating()` in
// @/lib/player-ratings, fed by the canonical `countPlayerMetrics()` counts —
// the same numbers the Players board and the Match Report PDF show. This
// module only AGGREGATES those per-match ratings across the filtered scope
// (season average, recent form); it never re-derives a rating formula.

import { countPlayerMetrics, eventsOfPlayer } from "@/lib/match-player-stats";
import { matchRating } from "@/lib/player-ratings";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import { registerStatistic } from "../registry/statistic-registry";
import type {
  PlayerStatisticContext,
  StatisticEventRow,
} from "../core/statistic-types";

export interface MatchRatingEntry {
  matchId: string;
  kickoff: string;
  rating: number;
  minutes: number | null;
  lowMinutes: boolean;
  minutesAssumed: boolean;
}

/**
 * One canonical rating per played match in the filtered scope, ordered by
 * kickoff (oldest first). Matches with no events still rate (base 6.0 with
 * passing/volume deltas only) exactly as the match report would show them.
 */
export function perMatchRatings(ctx: PlayerStatisticContext): MatchRatingEntry[] {
  const eventsByMatch = new Map<string, StatisticEventRow[]>();
  for (const e of ctx.events) {
    const list = eventsByMatch.get(e.match_id);
    if (list) list.push(e);
    else eventsByMatch.set(e.match_id, [e]);
  }
  const kickoffByMatch = new Map(ctx.matches.map((m) => [m.id, m.kickoff_at]));

  const out: MatchRatingEntry[] = [];
  for (const p of ctx.participations) {
    const rows = eventsByMatch.get(p.match_id) ?? [];
    // Primary-actor events plus related-actor credit (assists), matching the
    // engine's event scope. StatisticEventRow is a subset of OverlayEvent;
    // the counting predicates only read the shared fields.
    const own = [
      ...eventsOfPlayer(rows as unknown as OverlayEvent[], ctx.playerId),
      ...(rows.filter(
        (e) => e.related_player_id === ctx.playerId && e.player_id !== ctx.playerId,
      ) as unknown as OverlayEvent[]),
    ];
    const counts = countPlayerMetrics(own);
    const minutes = p.minutes_played > 0 ? p.minutes_played : null;
    const r = matchRating(counts, minutes, p.position);
    out.push({
      matchId: p.match_id,
      kickoff: kickoffByMatch.get(p.match_id) ?? "",
      rating: r.rating,
      minutes,
      lowMinutes: r.lowMinutes,
      minutesAssumed: r.minutesAssumed,
    });
  }

  out.sort((a, b) => a.kickoff.localeCompare(b.kickoff));
  return out;
}

/** Minutes-weighted season average; 0 when the player has no minutes. */
export function averageMatchRating(ctx: PlayerStatisticContext): number {
  const entries = perMatchRatings(ctx);
  let weight = 0;
  let sum = 0;
  for (const e of entries) {
    const w = e.minutes ?? 90;
    weight += w;
    sum += e.rating * w;
  }
  if (weight <= 0) return 0;
  return Math.round((sum / weight) * 10) / 10;
}

/** Most recent `n` per-match ratings, oldest → newest (form trend). */
export function ratingTrend(ctx: PlayerStatisticContext, n = 5): MatchRatingEntry[] {
  return perMatchRatings(ctx).slice(-n);
}

registerStatistic({
  id: "avg_match_rating",
  label: "Match Rating (avg)",
  category: "other",
  description:
    "Minutes-weighted average of the canonical per-match ratings (player-rating-v1).",
  per90: false,
  compute: (ctx) => averageMatchRating(ctx),
});
