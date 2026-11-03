// One global filter model for the whole Team Analysis section (Phase 8.10).
//
// Every Team module (Statistics, Passing, Attacking, Defending, Transitions,
// Set Pieces & GK, Sequences, Intelligence, Profile) reads the same
// `TeamStatisticFilters` value and converts it here — once — into the scope
// shape the Sequence Engine expects. No module keeps its own copy of this
// mapping any more, so a filter can never mean two different match sets.

import type { TeamStatisticFilters } from "@/lib/team-statistics";
import type { TeamSequenceScope } from "@/lib/team-sequence-analysis";

/** Competition kinds treated as official (friendlies / training excluded). */
export const OFFICIAL_COMPETITION_TYPES = ["league", "cup", "tournament"] as const;

const first = <T,>(v: T | T[] | undefined): T | undefined => (Array.isArray(v) ? v[0] : v);

/**
 * The statistics filters expressed as a Sequence Engine scope, so both
 * engines always aggregate the identical set of matches.
 */
export function toSequenceScope(f: TeamStatisticFilters): TeamSequenceScope {
  const scope: TeamSequenceScope = {};

  const season = first(f.season_id);
  if (season) scope.seasonId = season;

  // Explicit competition list wins; the boolean shorthands are expanded so a
  // "League only" / "Official only" choice reaches the Sequence Engine too.
  if (f.competition_type) {
    scope.competitionTypes = Array.isArray(f.competition_type)
      ? f.competition_type
      : [f.competition_type];
  } else if (f.official_only) {
    scope.competitionTypes = [...OFFICIAL_COMPETITION_TYPES];
  } else if (f.league_only) {
    scope.competitionTypes = ["league"];
  } else if (f.cup_only) {
    scope.competitionTypes = ["cup"];
  } else if (f.friendly_only) {
    scope.competitionTypes = ["friendly"];
  }

  const venue = first(f.venue_type);
  if (venue === "home" || venue === "away") scope.venue = venue;
  if (f.home_only) scope.venue = "home";
  if (f.away_only) scope.venue = "away";

  if (f.date_from) scope.dateFrom = f.date_from.slice(0, 10);
  if (f.date_to) scope.dateTo = f.date_to.slice(0, 10);
  if (f.match_ids?.length === 1) scope.matchId = f.match_ids[0];
  else if (f.match_ids && f.match_ids.length > 1) scope.matchIds = [...f.match_ids];
  if (f.include_unplayed) scope.includeUnplayed = true;

  return scope;
}

/** Number of active filter dimensions — used for "Reset" affordances. */
export function activeFilterCount(f: TeamStatisticFilters): number {
  return Object.keys(f).length;
}

export {
  useTeamFilters,
  resetTeamFilters,
  type TeamFilterState,
} from "./team-filter-store";
