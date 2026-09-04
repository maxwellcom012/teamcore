// Thin hook kept for existing call sites. All logic now lives in the shared
// architecture: `applyWorkspace` (shared match scope) + `selectMapEvents`
// (single per-visualization narrowing helper).

import { useMemo } from "react";
import { applyWorkspace } from "@/components/matches/tagging/event-filters";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { WorkspaceStoreApi } from "@/components/matches/tagging/workspace-store";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import type { MatchEventType } from "@/lib/matches/event-schema";
import { selectMapEvents } from "./select-map-events";

export function useFilteredEvents(
  events: OverlayEvent[],
  store: WorkspaceStoreApi,
  roster: RosterPlayer[],
  eventTypes: readonly MatchEventType[],
  extraFilter?: (e: OverlayEvent) => boolean,
): OverlayEvent[] {
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  return useMemo(() => {
    const scoped = applyWorkspace(events, store.state, rosterMap);
    return selectMapEvents(scoped, { eventTypes }, extraFilter);
  }, [events, store.state, rosterMap, eventTypes, extraFilter]);
}
