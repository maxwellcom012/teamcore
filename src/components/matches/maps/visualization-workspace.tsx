// Visualization Center — orchestration/layout only.
// Match Header -> Toolbar -> Filter Bar -> Stage (60-65%) + Analysis Panel.
// All filtering flows through the shared workspace store and the existing
// map registry; no engine, tagging or data logic lives here.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMatchAnalysisSettings } from "@/hooks/use-match-analysis-settings";
import { FileDown, Filter, Flame, ListVideo, Map as MapIcon, Play, Route as RouteIcon, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MapProvider } from "./map-engine/map-provider";
import { ClipPlayerProvider, useClipPlayer } from "./video/clip-player-provider";
import { MapViewportProvider } from "./map-engine/map-viewport";
import { MapOptionsProvider, MapOptionControls } from "./map-engine/map-options";
import { getMap, listMaps } from "./map-engine/map-registry";
import { hasVideoTiming } from "@/lib/matches/video-clip";
import { usePermissions } from "@/hooks/use-permissions";
import { useMatchScope } from "./map-engine/match-scope";
import { countEventsByMap, selectMapEvents } from "./map-engine/select-map-events";
import { useVizValidation } from "./map-engine/viz-validate";

import { type AttackDirectionMap } from "./map-engine/orient-events";
import { AttackDirectionStatus } from "./center/attack-direction-toggle";

import { sortMaps } from "./center/viz-catalogue";
import { VizNavPanel, VizNavCompact } from "./center/viz-nav";
import { VizFilterBar } from "./center/viz-filter-bar";
import { VizStageCard } from "./center/viz-stage-card";
import {
  EMPTY_VIZ_EVENT_FILTER,
  VizEventFilters,
  matchesVizEventFilter,
  type VizEventFilter,
} from "./center/viz-event-filters";
import { VizPlaylist } from "./center/viz-playlist";
import { VizAnalysisPanel } from "./center/viz-analysis-panel";
import { HeatmapBoard } from "./center/heatmap-board";
import { VizGoalFace } from "./center/viz-goal-face";
import { VizPassSonar } from "./center/viz-pass-sonar";
import { VizCarries } from "./center/viz-carries";
import {
  VizMatchHeader,
  type VizMatchInfo,
  type VizPeriodKey,
} from "./center/viz-match-header";
import { PlayerAnalysisBoard } from "./players/player-analysis-board";
import { MatchReportDialog } from "./report/match-report-dialog";
import { HalfComparisonBoard } from "./half-comparison/half-comparison-board";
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

  const [view, setView] = useState<"maps" | "players" | "halves">("maps");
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
  // Per-visualization event chips (outcome / event type) and the Map ↔ Playlist
  // mode. Presentation only: both narrow the same shared scope.
  const [eventFilter, setEventFilter] = useState<VizEventFilter>(EMPTY_VIZ_EVENT_FILTER);
  const [mode, setMode] = useState<"map" | "playlist">("map");
  const [shotView, setShotView] = useState<"pitch" | "goal">("pitch");
  const onChangeMap = useCallback((id: string) => {
    setActiveId(id);
    setHidden(new Set<string>());
    setEventFilter(EMPTY_VIZ_EVENT_FILTER);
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
    return (e: OverlayEvent) => {
      if (own && !own(e)) return false;
      if (!matchesVizEventFilter(e, eventFilter)) return false;
      return !legendPredicates.some((p) => p(e));
    };
  }, [map, hidden, eventFilter]);

  const filteredEvents = useMemo(
    () =>
      map
        ? selectMapEvents(
            scope.events,
            { eventTypes: map.eventTypes, dedupe: map.dedupe },
            extraFilter,
          )
        : [],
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

  // Match-period selector (header). Full Match clears the period filter.
  const periodKey: VizPeriodKey = store.state.filters.periods.includes("first_half")
    ? "first_half"
    : store.state.filters.periods.includes("second_half")
      ? "second_half"
      : "all";
  const onPeriodChange = useCallback(
    (next: VizPeriodKey) =>
      store.actions.patchFilters({ periods: next === "all" ? [] : [next] }),
    [store.actions],
  );

  // Per-map event counts for the navigation panel, from the shared scope.
  const allMaps = useMemo(() => sortMaps(listMaps()), []);
  const mapCounts = useMemo(() => countEventsByMap(scope.events, allMaps), [scope.events, allMaps]);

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

  /** Playlist activation: selects the exact same event id, without opening the
   *  modal overlay (the inline playlist player already shows the clip). */
  const onActivateFromPlaylist = useCallback(
    (id: string) => store.actions.setSelection([id]),
    [store.actions],
  );

  // Video availability indicator for the active visualization.
  const videoReadyCount = useMemo(() => {
    if (!clips.hasAnySource) return 0;
    let n = 0;
    for (const e of filteredEvents) {
      if (hasVideoTiming(e) && clips.clipStatus(e) === "ready") n++;
    }
    return n;
  }, [clips, filteredEvents]);

  if (!map) return <div className="text-sm text-muted-foreground">No maps registered.</div>;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <VizMatchHeader
        match={match}
        eventCount={events.length}
        period={periodKey}
        onPeriodChange={onPeriodChange}
      />

      <div className="flex flex-col gap-2 rounded-2xl border bg-card/60 p-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex overflow-hidden rounded-lg border">
            <button
              type="button"
              onClick={() => setView("maps")}
              aria-pressed={view === "maps"}
              className={
                view === "maps"
                  ? "h-8 bg-primary px-3 text-xs font-semibold text-primary-foreground"
                  : "h-8 px-3 text-xs font-semibold text-muted-foreground hover:bg-muted"
              }
            >
              Event maps
            </button>
            <button
              type="button"
              onClick={() => setView("players")}
              aria-pressed={view === "players"}
              className={
                view === "players"
                  ? "h-8 bg-primary px-3 text-xs font-semibold text-primary-foreground"
                  : "h-8 px-3 text-xs font-semibold text-muted-foreground hover:bg-muted"
              }
            >
              <Users className="mr-1 inline h-3.5 w-3.5" /> Players
            </button>
            <button
              type="button"
              onClick={() => setView("halves")}
              aria-pressed={view === "halves"}
              className={
                view === "halves"
                  ? "h-8 bg-primary px-3 text-xs font-semibold text-primary-foreground"
                  : "h-8 px-3 text-xs font-semibold text-muted-foreground hover:bg-muted"
              }
            >
              Half vs Half
            </button>
            {/* Event maps stay about single events; whole possessions live in the
                dedicated Sequence Analysis workspace. */}
            <Link
              to="/matches/$id/sequences"
              params={{ id: matchId }}
              className="h-8 px-3 text-xs font-semibold leading-8 text-muted-foreground hover:bg-muted"
              title="Analyse whole possessions instead of single events"
            >
              <RouteIcon className="mr-1 inline h-3.5 w-3.5" /> Sequences
            </Link>
          </div>

          <AttackDirectionStatus
            matchId={matchId}
            periods={periods}
            detail={directionDetail}
            canEdit={canManageTagging}
          />

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {view === "maps" && (
              <Button
                variant={mode === "playlist" ? "default" : "outline"}
                size="sm"
                onClick={() => setMode((m) => (m === "playlist" ? "map" : "playlist"))}
                aria-pressed={mode === "playlist"}
                title="Review the current visualization as a video playlist"
              >
                {mode === "playlist" ? (
                  <MapIcon className="mr-1 h-4 w-4" />
                ) : (
                  <ListVideo className="mr-1 h-4 w-4" />
                )}
                {mode === "playlist" ? "Show map" : "Video playlist"}
              </Button>
            )}
            {view === "maps" && mode === "map" && (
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
              <Filter className="mr-1 h-4 w-4" /> Filters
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
        </div>

        <VizFilterBar store={store} roster={roster} />
      </div>

      <FocusModeBar store={store} roster={roster} possessions={possessions} />

      {view === "halves" && (
        <HalfComparisonBoard
          events={scope.oriented}
          {...(match?.opponent ? { title: `vs ${match.opponent}` } : {})}
        />
      )}

      {view === "players" && (
        <PlayerAnalysisBoard events={playerScopedEvents} roster={roster} minutes={minutes} />
      )}

      {view === "maps" && (
        <MapOptionsProvider key={map.id} options={map.options} choices={map.choices}>
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
          <VizNavCompact
            activeId={map.id}
            onChange={onChangeMap}
            counts={mapCounts}
            className="lg:hidden"
          />
          <VizNavPanel
            activeId={map.id}
            onChange={onChangeMap}
            counts={mapCounts}
            className="hidden lg:flex"
          />

          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-col gap-2 rounded-xl border bg-card/60 p-2.5">
              <VizEventFilters
                events={baseForCounts}
                value={eventFilter}
                onChange={setEventFilter}
              />
              <MapOptionControls options={map.options} choices={map.choices} />
            </div>

            {mode === "playlist" ? (
              <VizPlaylist
                title={`${map.category.replace(/_/g, " ")} — ${map.title}`}
                events={filteredEvents}
                roster={rosterMap}
                matchLabel={
                  match?.homeAway === "away"
                    ? `${match?.opponent ?? "Opponent"} vs SHABANA FC`
                    : `SHABANA FC vs ${match?.opponent ?? "Opponent"}`
                }
                activeId={store.state.selection[0] ?? null}
                onActivate={onActivateFromPlaylist}
              />
            ) : (
            <div className="flex min-w-0 flex-col gap-3">
            {map.id === "shot-map" && (
              <div className="inline-flex w-fit rounded-lg border bg-card p-1" role="tablist" aria-label="Shot view">
                {(["pitch", "goal"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="tab"
                    aria-selected={shotView === v}
                    onClick={() => setShotView(v)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${shotView === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {v === "pitch" ? "Pitch view" : "Goal frame view"}
                  </button>
                ))}
              </div>
            )}
            <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-2">
              {map.id === "shot-map" && shotView === "goal" ? (
                <VizGoalFace events={filteredEvents} roster={rosterMap} />
              ) : (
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
                totalEvents={events.length}
                videoEvents={videoReadyCount}
              />
              )}
              <VizAnalysisPanel
                map={map}
                events={filteredEvents}
                roster={rosterMap}
                totalEvents={events.length}
              />
            </div>
            </div>
            )}

            {mode === "map" && map.id === "pass-map" && <VizPassSonar events={filteredEvents} />}
            {mode === "map" && map.id === "dribbles-map" && (
              <VizCarries events={filteredEvents} roster={rosterMap as never} />
            )}

            {mode === "map" && (showHeatmaps || map.id.includes("heat-map")) && (
              <HeatmapBoard events={filteredEvents} roster={rosterMap} />
            )}
          </div>
        </div>
        </MapOptionsProvider>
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
