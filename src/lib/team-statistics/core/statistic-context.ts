// Filtering + context assembly for the Team Statistics Engine. Pure. No I/O.
//
// Two behaviours matter for correctness:
//   1. Only finished matches are aggregated by default (a scheduled or
//      still-running match has no, or partial, data and would corrupt every
//      per-match average).
//   2. Event coordinates are oriented once, per match, with the SAME shared
//      normalizer the Visualization Center uses, so "forward" means the same
//      thing on every screen.

import { orientEvents } from "@/components/matches/maps/map-engine/orient-events";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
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

const FINISHED_STATUSES = new Set(["completed", "abandoned"]);
const IN_PROGRESS_STATUSES = new Set(["live"]);

/** Whether a match may be aggregated at all under the given policy. */
export function matchIsCountable(
  m: TeamStatisticMatchRow,
  f: TeamStatisticFilters,
): boolean {
  const status = (m.status ?? "").toLowerCase();
  if (!status) return true; // legacy rows without a status stay included
  if (FINISHED_STATUSES.has(status)) return true;
  if (IN_PROGRESS_STATUSES.has(status)) return f.include_in_progress === true;
  return f.include_unplayed === true;
}

/** True when a match satisfies the given filters. */
export function matchPassesFilters(
  m: TeamStatisticMatchRow,
  f: TeamStatisticFilters,
): boolean {
  if (!matchIsCountable(m, f)) return false;

  if (f.match_ids && !f.match_ids.includes(m.id)) return false;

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

/**
 * Orient one match's events so our team always attacks towards +x, reusing the
 * shared Visualization normalizer (analyst setting → auto-detect → sibling
 * half). Stored rows are never modified.
 */
function orientMatchEvents(
  events: TeamStatisticEventRow[],
  match: TeamStatisticMatchRow | undefined,
): TeamStatisticEventRow[] {
  const hasCoords = events.some((e) => e.x_start != null || e.x_end != null);
  if (!hasCoords) return events;
  const oriented = orientEvents(
    events as unknown as OverlayEvent[],
    match?.attack_direction ?? null,
  );
  return oriented as unknown as TeamStatisticEventRow[];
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
  for (const [matchId, list] of eventsByMatch) {
    eventsByMatch.set(matchId, orientMatchEvents(list, matchById.get(matchId)));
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

const DEFAULT_MATCH_MINUTES = 90;

/** Build a TeamStatisticContext given the filters. */
export function buildTeamContext(
  filters: TeamStatisticFilters,
  idx: IndexedTeamDataset,
): TeamStatisticContext {
  const matches: TeamStatisticMatchRow[] = [];
  const events: TeamStatisticEventRow[] = [];
  const participations: TeamStatisticParticipationRow[] = [];
  let totalMinutes = 0;

  for (const m of idx.matches) {
    if (!matchPassesFilters(m, filters)) continue;
    matches.push(m);
    totalMinutes += m.duration_minutes ?? DEFAULT_MATCH_MINUTES;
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
    totalMinutes,
  };
}
