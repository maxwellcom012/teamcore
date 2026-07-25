// Filtering + context assembly. Pure. No I/O.

import type {
  PlayerStatisticContext,
  PlayerStatisticsDataset,
  StatisticEventRow,
  StatisticFilters,
  StatisticMatchRow,
  StatisticParticipationRow,
} from "./statistic-types";

function asArray<T>(v: T | T[] | undefined): T[] | undefined {
  if (v == null) return undefined;
  return Array.isArray(v) ? v : [v];
}

/** True when a match satisfies the given filters. */
export function matchPassesFilters(m: StatisticMatchRow, f: StatisticFilters): boolean {
  const seasons = asArray(f.season_id);
  if (seasons && (m.season_id == null || !seasons.includes(m.season_id))) return false;

  const comps = asArray(f.competition_type);
  if (comps && !comps.includes(m.competition_type)) return false;

  const venues = asArray(f.venue_type);
  if (venues && !venues.includes(m.venue_type as never)) return false;

  if (f.official_only) {
    if (m.competition_type === "friendly" || m.competition_type === "training_match") {
      return false;
    }
  }

  if (f.date_from && m.kickoff_at < f.date_from) return false;
  if (f.date_to && m.kickoff_at > f.date_to) return false;

  return true;
}

/** Index a dataset for repeated queries. Prevents O(n·m) work per player. */
export interface IndexedDataset {
  matches: StatisticMatchRow[];
  matchById: Map<string, StatisticMatchRow>;
  participationsByPlayer: Map<string, StatisticParticipationRow[]>;
  eventsByPlayer: Map<string, StatisticEventRow[]>; // keyed by player_id
  eventsByRelatedPlayer: Map<string, StatisticEventRow[]>; // keyed by related_player_id
}

export function indexDataset(dataset: PlayerStatisticsDataset): IndexedDataset {
  const matchById = new Map<string, StatisticMatchRow>();
  for (const m of dataset.matches) matchById.set(m.id, m);

  const participationsByPlayer = new Map<string, StatisticParticipationRow[]>();
  for (const p of dataset.participations) {
    const list = participationsByPlayer.get(p.player_id);
    if (list) list.push(p);
    else participationsByPlayer.set(p.player_id, [p]);
  }

  const eventsByPlayer = new Map<string, StatisticEventRow[]>();
  const eventsByRelatedPlayer = new Map<string, StatisticEventRow[]>();
  for (const e of dataset.events) {
    if (e.player_id) {
      const list = eventsByPlayer.get(e.player_id);
      if (list) list.push(e);
      else eventsByPlayer.set(e.player_id, [e]);
    }
    if (e.related_player_id) {
      const list = eventsByRelatedPlayer.get(e.related_player_id);
      if (list) list.push(e);
      else eventsByRelatedPlayer.set(e.related_player_id, [e]);
    }
  }

  return {
    matches: dataset.matches,
    matchById,
    participationsByPlayer,
    eventsByPlayer,
    eventsByRelatedPlayer,
  };
}

/** Build a PlayerStatisticContext for one player given the filters. */
export function buildPlayerContext(
  playerId: string,
  filters: StatisticFilters,
  idx: IndexedDataset,
): PlayerStatisticContext {
  const allParticipations = idx.participationsByPlayer.get(playerId) ?? [];
  const allEvents = idx.eventsByPlayer.get(playerId) ?? [];

  // Step 1: keep only participations whose match passes filters.
  const participations: StatisticParticipationRow[] = [];
  const matches: StatisticMatchRow[] = [];
  const playedMatchIds = new Set<string>();
  for (const p of allParticipations) {
    const m = idx.matchById.get(p.match_id);
    if (!m) continue;
    if (!matchPassesFilters(m, filters)) continue;
    participations.push(p);
    matches.push(m);
    playedMatchIds.add(m.id);
  }

  // Step 2: events are scoped to matches the player was in AND passing
  // filters. Own events plus events where the player is `related_player_id`
  // (e.g. assist credit stored on the goal row).
  const events: StatisticEventRow[] = [];
  for (const e of allEvents) if (playedMatchIds.has(e.match_id)) events.push(e);
  const relatedEvents = idx.eventsByRelatedPlayer.get(playerId) ?? [];
  for (const e of relatedEvents) {
    if (playedMatchIds.has(e.match_id) && e.player_id !== playerId) events.push(e);
  }

  const totalMinutes = participations.reduce((s, p) => s + (p.minutes_played ?? 0), 0);

  return { playerId, filters, matches, participations, events, totalMinutes };
}

/** All distinct player ids present in a dataset (participation-based). */
export function listDatasetPlayerIds(dataset: PlayerStatisticsDataset): string[] {
  const seen = new Set<string>();
  for (const p of dataset.participations) seen.add(p.player_id);
  return Array.from(seen);
}
