// Visualization Center — orchestration/layout only.
// Match Header -> Toolbar -> Filter Bar -> Stage (60-65%) + Analysis Panel.
// All filtering flows through the shared workspace store and the existing
// map registry; no engine, tagging or data logic lives here.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMatchAnalysisSettings } from "@/hooks/use-match-analysis-settings";
import { FileDown, Filter, Flame, Play, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MapProvider } from "./map-engine/map-provider";
import { ClipPlayerProvider, useClipPlayer } from "./video/clip-player-provider";
import { MapViewportProvider } from "./map-engine/map-viewport";
import { getMap, listMaps } from "./map-engine/map-registry";
import { usePermissions } from "@/hooks/use-permissions";
import { useMatchScope } from "./map-engine/match-scope";
import { selectMapEvents } from "./map-engine/select-map-events";
import { useVizValidation } from "./map-engine/viz-validate";

import { type AttackDirectionMap } from "./map-engine/orient-events";
import { AttackDirectionStatus } from "./center/attack-direction-toggle";

import { sortMaps } from "./center/viz-catalogue";
import { VizToolbar } from "./center/viz-toolbar";
import { VizFilterBar } from "./center/viz-filter-bar";
import { VizStageCard } from "./center/viz-stage-card";
import { VizAnalysisPanel } from "./center/viz-analysis-panel";
import { HeatmapBoard } from "./center/heatmap-board";
import { VizMatchHeader, type VizMatchInfo } from "./center/viz-match-header";
import { PlayerAnalysisBoard } from "./players/player-analysis-board";
import { MatchReportDialog } from "./report/match-report-dialog";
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
  match?: VizMatchInfo;
  /** Stored per-period attacking direction; undefined = auto-detect. */
  attackDirection?: AttackDirectionMap | null;
  /** player_id -> minutes played, for the per-player analysis board. */
  minutes?: ReadonlyMap<string, number | null>;
}

export function VisualizationWorkspace(props: VisualizationWorkspaceProps) {
  const clipRoster = useMemo(
    () => new Map(props.roster.map((r) => [r.id, r])),
    [props.roster],
  );
  return (
    <TooltipProvider delayDuration={200}>
      <MapProvider>
        <MapViewportProvider>
          <ClipPlayerProvider matchId={props.matchId} roster={clipRoster}>
            <VisualizationWorkspaceInner {...props} />
          </ClipPlayerProvider>
        </MapViewportProvider>
      </MapProvider>
    </TooltipProvider>
  );
}

function VisualizationWorkspaceInner({
  matchId,
  events: rawEvents,
  roster,
  possessions,
  match,
  attackDirection,
  minutes,
}: VisualizationWorkspaceProps) {
  // Sides swap at half time, so every map works on direction-normalized
  // coordinates: our team always attacks to the right. The direction is decided
  // by the analyst in the Tagging Workspace; here it is read-only.
  const { hasAnyPermission } = usePermissions();
  const canManageTagging = hasAnyPermission([
    "match_analysis.manage",
    "match_analysis.tag",
    "match_analysis.review",
  ]);
  const direction = useMemo<AttackDirectionMap>(() => attackDirection ?? {}, [attackDirection]);

  const store = useWorkspaceStore(matchId);

  // One shared, oriented + workspace-filtered match scope. Every consumer
  // below (stage, panel, player board, legend counts) reads it.
  const scope = useMatchScope(rawEvents, direction, store.state, roster);
  const events = scope.oriented;
  const directionDetail = scope.directionDetail;
  const periods = scope.periods;
  const [activeId, setActiveId] = useState<string>(() => sortMaps(listMaps())[0]?.id ?? "pass-map");
  const map = getMap(activeId) ?? sortMaps(listMaps())[0];

  const [view, setView] = useState<"maps" | "players">("maps");
  const [showHeatmaps, setShowHeatmaps] = useState(false);
  // Phase 2 — configured defaults (Match & Analysis settings) seed the first
  // render only; the analyst stays in control afterwards.
  const analysisSettings = useMatchAnalysisSettings();
  const defaultsApplied = useRef(false);
  useEffect(() => {
    if (defaultsApplied.current) return;
    defaultsApplied.current = true;
    const { defaultMapId, heatmapsOn } = analysisSettings.visualization;
    if (defaultMapId && getMap(defaultMapId)) setActiveId(defaultMapId);
    if (heatmapsOn) setShowHeatmaps(true);
  }, [analysisSettings]);
  const [reportOpen, setReportOpen] = useState(false);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set<string>());
  const onChangeMap = useCallback((id: string) => {
    setActiveId(id);
    setHidden(new Set<string>());
  }, []);
  const onToggleLegend = useCallback((label: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }, []);

  // Presentation-level filter: the map's own filter plus the legend toggles.
  const extraFilter = useMemo(() => {
    const legendPredicates = (map?.legend ?? [])
      .filter((it) => it.match && hidden.has(it.label))
      .map((it) => it.match!);
    const own = map?.filter;
    if (!legendPredicates.length && !own) return undefined;
    return (e: OverlayEvent) => {
      if (own && !own(e)) return false;
      return !legendPredicates.some((p) => p(e));
    };
  }, [map, hidden]);

  const filteredEvents = useMemo(
    () =>
      map ? selectMapEvents(scope.events, { eventTypes: map.eventTypes }, extraFilter) : [],
    [scope.events, map, extraFilter],
  );

  // Player board reads every scoped event, not just one map's allow-list.
  const playerScopedEvents = scope.events;

  const rosterMap = scope.roster;
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const selectedIds = useMemo(() => new Set(store.state.selection), [store.state.selection]);
  const bookmarkedIds = useMemo(() => new Set(store.state.bookmarks), [store.state.bookmarks]);

  // Legend counts are computed against the unhidden-map view so numbers stay
  // stable while chips are toggled off.
  const baseForCounts = useMemo(
    () => (map ? selectMapEvents(scope.events, map) : []),
    [scope.events, map],
  );
  const legendCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const it of map?.legend ?? []) {
      if (it.match) out[it.label] = baseForCounts.filter(it.match).length;
    }
    return out;
  }, [map, baseForCounts]);

  // Development-only guards: invalid coordinates, out-of-scope or duplicated
  // events, missing geometry the view needs. Never alters what is drawn.
  useVizValidation(map, filteredEvents, scope, periods);

  // Phase 4 — one shared clip player: any map's onSelect can open the video
  // moment for the event it just selected.
  const clips = useClipPlayer();
  const eventById = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const onSelect = useCallback(
    (id: string, opts?: { additive?: boolean }) => {
      if (opts?.additive) {
        store.actions.toggleSelected(id);
        return;
      }
      store.actions.setSelection([id]);
      if (clips.autoOpen) {
        const ev = eventById.get(id);
        if (ev) clips.openClip(ev);
      }
    },
    [store.actions, clips, eventById],
  );

  if (!map) return <div className="text-sm text-muted-foreground">No maps registered.</div>;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <VizMatchHeader match={match} eventCount={events.length} />

      <div className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant={view === "maps" ? "default" : "outline"}
          onClick={() => setView("maps")}
        >
          Maps
        </Button>
        <Button
          size="sm"
          variant={view === "players" ? "default" : "outline"}
          onClick={() => setView("players")}
        >
          <Users className="mr-1 h-4 w-4" /> Players
        </Button>
      </div>

      {view === "maps" && <VizToolbar activeId={map.id} onChange={onChangeMap} />}

      <VizFilterBar store={store} roster={roster} />

      <AttackDirectionStatus
        matchId={matchId}
        periods={periods}
        detail={directionDetail}
        canEdit={canManageTagging}
      />


      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:flex sm:flex-wrap sm:justify-between">
        <Badge variant="secondary" className="tabular-nums">
          {view === "maps"
            ? `${filteredEvents.length} / ${events.length} events in view`
            : `${playerScopedEvents.length} / ${events.length} events in view`}
        </Badge>
        {view === "maps" && (
          <Button
            variant={showHeatmaps ? "default" : "outline"}
            size="sm"
            onClick={() => setShowHeatmaps((v) => !v)}
            aria-pressed={showHeatmaps}
          >
            <Flame className="mr-1 h-4 w-4" /> Heatmaps
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => store.actions.setPanelOpen(true)}>
          <Filter className="mr-1 h-4 w-4" /> Advanced filters
          {store.activeFilterCount > 0 && (
            <Badge variant="default" className="ml-1.5 h-5 px-1.5">
              {store.activeFilterCount}
            </Badge>
          )}
        </Button>
        {clips.hasAnySource && (
          <Button
            variant={clips.autoOpen ? "default" : "outline"}
            size="sm"
            onClick={() => clips.setAutoOpen(!clips.autoOpen)}
            aria-pressed={clips.autoOpen}
            title="Open the video clip when an event is clicked on a map"
          >
            <Play className="mr-1 h-4 w-4" /> Auto-play clips
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => setReportOpen(true)}>
          <FileDown className="mr-1 h-4 w-4" /> Report
        </Button>
      </div>

      <FocusModeBar store={store} roster={roster} possessions={possessions} />

      {view === "players" && (
        <PlayerAnalysisBoard events={playerScopedEvents} roster={roster} minutes={minutes} />
      )}

      {view === "maps" && (
        <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
          <VizStageCard
            map={map}
            events={filteredEvents}
            roster={rosterMap}
            hoveredId={hoveredId}
            selectedIds={selectedIds}
            bookmarkedIds={bookmarkedIds}
            onHover={setHoveredId}
            onSelect={onSelect}
            hiddenLegend={hidden}
            onToggleLegend={onToggleLegend}
            legendCounts={legendCounts}
            filename={`${map.id}-${matchId}`}
          />
          <VizAnalysisPanel
            map={map}
            events={filteredEvents}
            roster={rosterMap}
            totalEvents={events.length}
          />
        </div>
      )}

      {view === "maps" && (showHeatmaps || map.id.includes("heat-map")) && (
        <HeatmapBoard events={filteredEvents} roster={rosterMap} />
      )}

      <WorkspacePanel
        store={store}
        roster={roster}
        events={filteredEvents}
        possessions={possessions}
      />

      <MatchReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        match={match}
        events={events}
        roster={roster}
        store={store}
        minutes={minutes}
      />
    </div>
  );
}
