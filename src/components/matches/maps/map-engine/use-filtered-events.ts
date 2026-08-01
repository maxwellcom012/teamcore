// Composes filtered events from raw match events + the shared workspace
// store + the active map's eventTypes allow-list. Everything downstream
// (layers, plugins) consumes this exact array — layers/filters/focus
// therefore apply to every map with zero per-map code.

import { useMemo } from "react";
import { applyWorkspace } from "@/components/matches/tagging/event-filters";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { WorkspaceStoreApi } from "@/components/matches/tagging/workspace-store";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { MatchEventType } from "@/lib/matches/event-schema";

export function useFilteredEvents(
  events: OverlayEvent[],
  store: WorkspaceStoreApi,
  roster: RosterPlayer[],
  eventTypes: readonly MatchEventType[],
  extraFilter?: (e: OverlayEvent) => boolean,
): OverlayEvent[] {
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  const allowed = useMemo(() => new Set<string>(eventTypes), [eventTypes]);
  return useMemo(() => {
    const filtered = applyWorkspace(events, store.state, rosterMap);
    const byType = filtered.filter((e) => allowed.has(e.event_type));
    return extraFilter ? byType.filter(extraFilter) : byType;
  }, [events, store.state, rosterMap, allowed, extraFilter]);
}
