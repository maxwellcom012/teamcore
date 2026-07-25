// Filtering + context assembly for the Team Statistics Engine. Pure. No I/O.

import type {
  TeamStatisticContext,
  TeamStatisticEventRow,
  TeamStatisticFilters,
  TeamStatisticMatchRow,
  TeamStatisticParticipationRow,
  TeamStatisticsDataset,
} from "./statistic-types";

function asArray<T>(v: T | T[] | undefined): T[] | undefined {
  if (v == null) return undefined;
  return Array.isArray(v) ? v : [v];
}

/** True when a match satisfies the given filters. */
export function matchPassesFilters(
  m: TeamStatisticMatchRow,
  f: TeamStatisticFilters,
): boolean {
  const seasons = asArray(f.season_id);
  if (seasons && (m.season_id == null || !seasons.includes(m.season_id))) return false;

  const comps = asArray(f.competition_type);
  if (comps && !comps.includes(m.competition_type)) return false;

  if (f.league_only && m.competition_type !== "league") return false;
  if (f.cup_only && m.competition_type !== "cup" && m.competition_type !== "tournament") {
    return false;
  }
  if (f.friendly_only && m.competition_type !== "friendly") return false;
  if (f.official_only) {
    if (m.competition_type === "friendly" || m.competition_type === "training_match") {
      return false;
    }
  }

  const venues = asArray(f.venue_type);
  if (venues && !venues.includes(m.venue_type as never)) return false;
  if (f.home_only && m.venue_type !== "home") return false;
  if (f.away_only && m.venue_type !== "away") return false;

  if (f.date_from && m.kickoff_at < f.date_from) return false;
  if (f.date_to && m.kickoff_at > f.date_to) return false;

  return true;
}

/** Index a dataset for repeated queries. Prevents O(n·m) work per filter run. */
export interface IndexedTeamDataset {
  matches: TeamStatisticMatchRow[];
  matchById: Map<string, TeamStatisticMatchRow>;
  eventsByMatch: Map<string, TeamStatisticEventRow[]>;
  participationsByMatch: Map<string, TeamStatisticParticipationRow[]>;
}

export function indexDataset(dataset: TeamStatisticsDataset): IndexedTeamDataset {
  const matchById = new Map<string, TeamStatisticMatchRow>();
  for (const m of dataset.matches) matchById.set(m.id, m);

  const eventsByMatch = new Map<string, TeamStatisticEventRow[]>();
  for (const e of dataset.events) {
    const list = eventsByMatch.get(e.match_id);
    if (list) list.push(e);
    else eventsByMatch.set(e.match_id, [e]);
  }

  const participationsByMatch = new Map<string, TeamStatisticParticipationRow[]>();
  for (const p of dataset.participations) {
    const list = participationsByMatch.get(p.match_id);
    if (list) list.push(p);
    else participationsByMatch.set(p.match_id, [p]);
  }

  return {
    matches: dataset.matches,
    matchById,
    eventsByMatch,
    participationsByMatch,
  };
}

/** Build a TeamStatisticContext given the filters. */
export function buildTeamContext(
  filters: TeamStatisticFilters,
  idx: IndexedTeamDataset,
): TeamStatisticContext {
  const matches: TeamStatisticMatchRow[] = [];
  const events: TeamStatisticEventRow[] = [];
  const participations: TeamStatisticParticipationRow[] = [];

  for (const m of idx.matches) {
    if (!matchPassesFilters(m, filters)) continue;
    matches.push(m);
    const es = idx.eventsByMatch.get(m.id);
    if (es) for (const e of es) events.push(e);
    const ps = idx.participationsByMatch.get(m.id);
    if (ps) for (const p of ps) participations.push(p);
  }

  return {
    filters,
    matches,
    events,
    participations,
    totalMatches: matches.length,
  };
}
