// Visualization workspace — standalone analysis surface. Depends only on:
//   - workspace-store (shared with tagging)
//   - filteredEvents (via use-filtered-events)
//   - MapDefinition (via the plugin registry)
// It does NOT import tagging-workspace or any tagging-only surface, so the
// same shell can be reused later inside Match Analysis, Player Reports,
// Team Reports, Opposition Analysis and Season Analysis.

import { useMemo, useState } from "react";
import { Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MapProvider } from "./map-engine/map-provider";
import { MapFrame } from "./map-engine/map-frame";
import { MapPicker } from "./map-picker";
import { getMap, listMaps } from "./map-engine/map-registry";
import { useFilteredEvents } from "./map-engine/use-filtered-events";
import { useWorkspaceStore } from "@/components/matches/tagging/workspace-store";
import { WorkspacePanel } from "@/components/matches/tagging/workspace-panel";
import { FocusModeBar } from "@/components/matches/tagging/focus-mode-bar";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";

export interface VisualizationWorkspaceProps {
  matchId: string;
  events: OverlayEvent[];
  roster: RosterPlayer[];
  possessions: Array<{ id: string; index: number; team: string }>;
}

export function VisualizationWorkspace({
  matchId,
  events,
  roster,
  possessions,
}: VisualizationWorkspaceProps) {
  return (
    <MapProvider>
      <VisualizationWorkspaceInner
        matchId={matchId}
        events={events}
        roster={roster}
        possessions={possessions}
      />
    </MapProvider>
  );
}

function VisualizationWorkspaceInner({
  matchId,
  events,
  roster,
  possessions,
}: VisualizationWorkspaceProps) {
  const store = useWorkspaceStore(matchId);
  const [activeId, setActiveId] = useState<string>(() => listMaps()[0]?.id ?? "pass-map");
  const map = getMap(activeId) ?? listMaps()[0];

  const filteredEvents = useFilteredEvents(events, store, roster, map?.eventTypes ?? []);
  const rosterMap = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const selectedIds = useMemo(() => new Set(store.state.selection), [store.state.selection]);
  const bookmarkedIds = useMemo(() => new Set(store.state.bookmarks), [store.state.bookmarks]);

  const onSelect = (id: string, opts?: { additive?: boolean }) => {
    if (opts?.additive) store.actions.toggleSelected(id);
    else store.actions.setSelection([id]);
  };

  if (!map) return <div className="text-sm text-muted-foreground">No maps registered.</div>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MapPicker activeId={activeId} onChange={setActiveId} />
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="tabular-nums">
            {filteredEvents.length} / {events.length} events
          </Badge>
          <Button variant="outline" size="sm" onClick={() => store.actions.setPanelOpen(true)}>
            <Filter className="mr-1 h-4 w-4" /> Analysis panel
            {store.activeFilterCount > 0 && (
              <Badge variant="default" className="ml-1.5 h-5 px-1.5">
                {store.activeFilterCount}
              </Badge>
            )}
          </Button>
        </div>
      </div>

      <FocusModeBar store={store} roster={roster} possessions={possessions} />

      <MapFrame
        map={map}
        events={filteredEvents}
        roster={rosterMap}
        hoveredId={hoveredId}
        selectedIds={selectedIds}
        bookmarkedIds={bookmarkedIds}
        onHover={setHoveredId}
        onSelect={onSelect}
      />

      <WorkspacePanel
        store={store}
        roster={roster}
        events={filteredEvents}
        possessions={possessions}
      />
    </div>
  );
}
