// Shared filter shape used by the Match Statistics Center. A single
// stateless payload the UI manipulates, then maps into each engine's
// native filter type. Pure data — no React, no engine imports besides
// their filter types.

import type { StatisticFilters as PlayerFilters } from "@/lib/player-statistics";
import type { TeamStatisticFilters } from "@/lib/team-statistics";

export type StatisticsScope =
  | "all"
  | "official"
  | "league"
  | "cup"
  | "tournament"
  | "friendly"
  | "training_match";

export type StatisticsVenue = "all" | "home" | "away";

export interface CommonStatisticsFilters {
  season_id?: string;
  scope: StatisticsScope;
  venue: StatisticsVenue;
  date_from?: string; // ISO yyyy-mm-dd
  date_to?: string; // ISO yyyy-mm-dd
}

export const DEFAULT_FILTERS: CommonStatisticsFilters = {
  scope: "all",
  venue: "all",
};

function applyScopeToTeam(f: CommonStatisticsFilters, out: TeamStatisticFilters): void {
  switch (f.scope) {
    case "all":
      return;
    case "official":
      out.official_only = true;
      return;
    case "league":
      out.league_only = true;
      return;
    case "cup":
      out.cup_only = true;
      return;
    case "friendly":
      out.friendly_only = true;
      return;
    case "tournament":
    case "training_match":
      out.competition_type = f.scope;
      return;
  }
}

function applyScopeToPlayer(f: CommonStatisticsFilters, out: PlayerFilters): void {
  switch (f.scope) {
    case "all":
      return;
    case "official":
      out.official_only = true;
      return;
    case "league":
    case "cup":
    case "tournament":
    case "friendly":
    case "training_match":
      out.competition_type = f.scope;
      return;
  }
}

export function toTeamFilters(f: CommonStatisticsFilters): TeamStatisticFilters {
  const out: TeamStatisticFilters = {};
  if (f.season_id) out.season_id = f.season_id;
  applyScopeToTeam(f, out);
  if (f.venue === "home") out.home_only = true;
  else if (f.venue === "away") out.away_only = true;
  if (f.date_from) out.date_from = f.date_from;
  if (f.date_to) out.date_to = f.date_to;
  return out;
}

export function toPlayerFilters(f: CommonStatisticsFilters): PlayerFilters {
  const out: PlayerFilters = {};
  if (f.season_id) out.season_id = f.season_id;
  applyScopeToPlayer(f, out);
  if (f.venue === "home" || f.venue === "away") out.venue_type = f.venue;
  if (f.date_from) out.date_from = f.date_from;
  if (f.date_to) out.date_to = f.date_to;
  return out;
}
