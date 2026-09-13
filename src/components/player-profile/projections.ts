// Phase 15A — Player Profile projections.
//
// Pure, stateless derivations built ON TOP OF the existing Player Statistics
// Engine and its IndexedDataset. No new statistics engine, no duplicated
// participation model — this file only reshapes engine data into per-match
// rows and small summary shapes the profile UI needs.

import type {
  IndexedDataset,
  StatisticEventRow,
  StatisticFilters,
  StatisticMatchRow,
  StatisticParticipationRow,
} from "@/lib/player-statistics";
import { matchPassesFilters } from "@/lib/player-statistics";
import { isGoalEvent, isShotAttempt } from "@/lib/matches/outcome-classification";
import { resolveShotAttempts } from "@/lib/matches/shot-resolution";

// ---------- Match history rows ----------

export interface MatchHistoryRow {
  match_id: string;
  kickoff_at: string; // ISO
  competition_type: string;
  competition_name: string | null;
  venue_type: string;
  position: string | null;
  is_starter: boolean;
  minutes: number;
  goals: number;
  assists: number;
}

function countPerMatch(
  events: StatisticEventRow[] | undefined,
  playerId: string,
  matchId: string,
  types: readonly string[],
): number {
  if (!events) return 0;
  let n = 0;
  for (const e of events) {
    if (e.match_id !== matchId) continue;
    if (e.player_id !== playerId) continue;
    if (types.includes(e.event_type)) n++;
  }
  return n;
}

/**
 * Goals through the canonical shot resolver, exactly like the Player
 * Statistics Engine: a goal is the RESULT of a shot, so a shot row tagged
 * "Goal", a converted penalty and a paired standalone `goal` row are the SAME
 * goal counted once.
 */
function goalsPerMatch(
  events: StatisticEventRow[] | undefined,
  playerId: string,
  matchId: string,
): number {
  if (!events) return 0;
  const rows = events.filter(
    (e) => e.match_id === matchId && e.player_id === playerId && isShotAttempt(e),
  );
  return resolveShotAttempts(rows).filter(isGoalEvent).length;
}


/**
 * Build the Match History rows for one player, applying the same filter set
 * the Player Statistics Engine uses (via `matchPassesFilters`).
 * Rows are sorted newest → oldest.
 */
export function buildMatchHistory(
  index: IndexedDataset,
  playerId: string,
  filters: StatisticFilters,
): MatchHistoryRow[] {
  const parts: StatisticParticipationRow[] =
    index.participationsByPlayer.get(playerId) ?? [];
  const playerEvents = index.eventsByPlayer.get(playerId);

  const rows: MatchHistoryRow[] = [];
  for (const p of parts) {
    const m: StatisticMatchRow | undefined = index.matchById.get(p.match_id);
    if (!m) continue;
    if (!matchPassesFilters(m, filters)) continue;

    rows.push({
      match_id: m.id,
      kickoff_at: m.kickoff_at,
      competition_type: String(m.competition_type),
      competition_name: m.competition_name,
      venue_type: String(m.venue_type),
      position: p.position,
      is_starter: p.is_starter,
      minutes: p.minutes_played,
      goals: goalsPerMatch(playerEvents, playerId, m.id),
      assists: countPerMatch(playerEvents, playerId, m.id, ["assist"]),
    });
  }

  rows.sort((a, b) => (a.kickoff_at < b.kickoff_at ? 1 : -1));
  return rows;
}

// ---------- Participation summary ----------

export interface ParticipationSummary {
  last_match: MatchHistoryRow | null;
  last_five: MatchHistoryRow[];
  total_minutes: number;
  average_minutes: number | null; // null when no matches
  starter_pct: number | null; // 0..100, null when no matches
  substitute_pct: number | null; // 0..100, null when no matches
}

/**
 * Derived from Match History rows so the summary and the table stay in
 * lock-step under any filter combination. Pure — no I/O, no engine mutation.
 */
export function buildParticipationSummary(
  history: MatchHistoryRow[],
): ParticipationSummary {
  const n = history.length;
  if (n === 0) {
    return {
      last_match: null,
      last_five: [],
      total_minutes: 0,
      average_minutes: null,
      starter_pct: null,
      substitute_pct: null,
    };
  }
  let totalMinutes = 0;
  let starters = 0;
  let subs = 0;
  for (const r of history) {
    totalMinutes += r.minutes;
    if (r.is_starter) starters++;
    else if (r.minutes > 0) subs++;
  }
  return {
    last_match: history[0] ?? null,
    last_five: history.slice(0, 5),
    total_minutes: totalMinutes,
    average_minutes: totalMinutes / n,
    starter_pct: (starters / n) * 100,
    substitute_pct: (subs / n) * 100,
  };
}
