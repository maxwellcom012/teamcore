// The single input every metric receives. Assembled once by the Analytics
// Engine from the Football Context layer, then passed unchanged to each
// metric so metrics never touch raw DB rows, orientation, or geometry.

import type { ContextEvent, ContextIndex, EventContext, PossessionContext } from "@/lib/football-context";

export interface AnalyticsFilters {
  teamId?: string;
  playerIds?: string[];
  segmentIds?: string[];   // e.g. ["first_half"] or a subset of clips
  minMinute?: number;
  maxMinute?: number;
}

export interface EventPair {
  event: ContextEvent;
  context: EventContext;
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
  if (filters.minMinute != null && event.minute != null && event.minute < filters.minMinute) return false;
  if (filters.maxMinute != null && event.minute != null && event.minute > filters.maxMinute) return false;
  return true;
}
