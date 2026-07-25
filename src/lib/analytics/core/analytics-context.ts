// The single input every metric receives. Assembled once by the Analytics
// Engine from the Football Context layer, then passed unchanged to each
// metric so metrics never touch raw DB rows, orientation, or geometry.

import type {
  ContextEvent,
  ContextIndex,
  EventContext,
  PossessionContext,
} from "@/lib/football-context";

export interface AnalyticsFilters {
  teamId?: string;
  playerIds?: string[];
  segmentIds?: string[]; // e.g. ["first_half"] or a subset of clips
  minMinute?: number;
  maxMinute?: number;
}

export interface EventPair {
  event: ContextEvent;
  context: EventContext;
}

// Optional match metadata, passed through unchanged today. Metrics may ignore
// this entirely; future metrics/reports can consume it without a new contract.
export interface AnalyticsMatchInfo {
  id?: string;
  date?: string;
  venue?: string;
  meta?: Record<string, unknown>;
}

export interface AnalyticsTeamInfo {
  id?: string;
  name?: string;
  meta?: Record<string, unknown>;
}

export interface AnalyticsCompetitionInfo {
  id?: string;
  name?: string;
  season?: string;
  meta?: Record<string, unknown>;
}

export interface AnalyticsFormationInfo {
  // e.g. "4-3-3"; positional map keyed by player id when available.
  shape?: string;
  positions?: Record<string, string>;
  meta?: Record<string, unknown>;
}

export interface AnalyticsContext {
  // Paired raw event + derived context, aligned by index.
  pairs: EventPair[];

  // Convenience projections (all reference the same underlying data).
  events: ContextEvent[];
  contexts: EventContext[];
  index: ContextIndex;
  possessions: PossessionContext[];

  filters: AnalyticsFilters;

  // Optional pass-through match metadata — safe to omit; existing metrics
  // do not read these fields.
  match?: AnalyticsMatchInfo;
  team?: AnalyticsTeamInfo;
  opponent?: AnalyticsTeamInfo;
  competition?: AnalyticsCompetitionInfo;
  formation?: AnalyticsFormationInfo;
  metadata?: Record<string, unknown>;
}

// Predicate helpers exposed to metrics so filtering logic stays consistent.
export function matchesFilters(pair: EventPair, filters: AnalyticsFilters): boolean {
  const { event, context } = pair;
  if (filters.playerIds && filters.playerIds.length > 0) {
    if (!event.player_id || !filters.playerIds.includes(event.player_id)) return false;
  }
  if (filters.segmentIds && filters.segmentIds.length > 0) {
    if (!filters.segmentIds.includes(context.segmentId)) return false;
  }
  if (filters.minMinute != null && event.minute != null && event.minute < filters.minMinute)
    return false;
  if (filters.maxMinute != null && event.minute != null && event.minute > filters.maxMinute)
    return false;
  return true;
}
