// Player Analysis — Event Maps analysis workspace.
//
// Layout only (Phase 1 redesign): a left navigation panel (grouped event maps +
// filters + match scope) and a right analysis panel (interactive pitch or video
// playlist). Every event still comes from `selectMapEvents` over the events the
// analysis engine already oriented and filtered, and clicking a marker still
// opens the shared clip resolver at the stored timestamp — no timing logic here.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListVideo,
  Map as MapIcon,
  Play,
  VideoOff,
} from "lucide-react";

import { FootballPitch } from "@/components/dashboard/football/FootballPitch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  EVENT_MAPS,
  eventAttributes,
  eventDistanceM,
  pitchZoneLabel,
  selectMapEvents,
  type AnalysisEvent,
  type AnalysisMatch,
  type EventMapDefinition,
} from "@/lib/player-analysis";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import { calculateShotXG, type XgEvent } from "@/lib/analytics/xg";
import { isShotAttempt, isGoalEvent, isShotBlocked, isShotOnTarget, isShotOutcomeKnown } from "@/lib/matches/outcome-classification";
import { ShotGlyph } from "@/components/analysis/shot-glyph";
import { useMultiMatchClip } from "@/components/matches/maps/video/multi-match-clip-provider";
import {
  eventColor,
  eventTypeLabel,
  minuteLabel,
  outcomeLabel,
  periodLabel,
} from "./event-map-marker";
import { DEFAULT_MENU_ITEM, EVENT_MENU, menuGroupFor } from "./event-map-menu";
import { ClipPlaylist } from "./clip-playlist";

/** Video availability is the stored timestamp, never a derived clock. */
const hasVideoTiming = (e: AnalysisEvent) =>
  typeof e.video_start_ms === "number" && Number.isFinite(e.video_start_ms);

/** xG for shot-family events only; null for anything else (Phase 3 model). */
function shotXgLabel(e: AnalysisEvent): string | null {
  if (!isShotAttempt(e)) return null;
  const r = calculateShotXG(e as unknown as XgEvent);
  return r.xg == null ? "xG unavailable (no location)" : `xG ${r.xg.toFixed(2)}`;
}

const W = 105;
const H = 68;
const px = (x: number) => (x / 100) * W;
const py = (y: number) => (y / 100) * H;

/** Analysis events carry the same fields the clip resolver needs. */
function toOverlayEvent(e: AnalysisEvent): OverlayEvent {
  return {
    id: e.id,
    event_type: e.event_type,
    outcome: e.outcome,
    minute: e.minute,
    second: e.second ?? 0,
    period: e.period,
    side: e.side,
    player_id: e.player_id,
    related_player_id: e.related_player_id,
    possession_id: null,
    x_start: e.x_start,
    y_start: e.y_start,
    x_end: e.x_end,
    y_end: e.y_end,
    video_source_id: e.video_source_id ?? null,
    video_start_ms: e.video_start_ms ?? null,
    video_end_ms: e.video_end_ms ?? null,
  };
}

export interface EventMapFocus {
  mapId: string;
  filterId: string;
  /** Bumped by the caller so repeated requests for the same map re-focus. */
  nonce: number;
}

type WorkspaceMode = "map" | "clips";

export function PlayerEventMap({
  events,
  matches,
  focus,
}: {
  /** The player's filtered, oriented events — same scope as tables/radar. */
  events: AnalysisEvent[];
  matches: AnalysisMatch[];
  /** Metric drill-down request: select this map + filter. */
  focus?: EventMapFocus;
}) {
  const clip = useMultiMatchClip();
  const [mapId, setMapId] = useState<string>(DEFAULT_MENU_ITEM.mapId);
  const [filterId, setFilterId] = useState<string>(DEFAULT_MENU_ITEM.filterId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [mode, setMode] = useState<WorkspaceMode>("map");
  const [matchScope, setMatchScope] = useState<string>("all");
  const [periodScope, setPeriodScope] = useState<string>("all");
  const [venueScope, setVenueScope] = useState<string>("all");
  const [openGroups, setOpenGroups] = useState<Set<string>>(
    () => new Set([EVENT_MENU[0]!.key]),
  );
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const def: EventMapDefinition = useMemo(
    () => EVENT_MAPS.find((m) => m.id === mapId) ?? EVENT_MAPS[0]!,
    [mapId],
  );

  const matchById = useMemo(() => new Map(matches.map((m) => [m.id, m])), [matches]);

  /** Presentation-level scope narrowing — no metric recalculation. */
  const scoped = useMemo(
    () =>
      events.filter((e) => {
        if (matchScope !== "all" && e.match_id !== matchScope) return false;
        if (periodScope !== "all" && e.period !== periodScope) return false;
        if (venueScope !== "all" && matchById.get(e.match_id)?.venue_type !== venueScope)
          return false;
        return true;
      }),
    [events, matchScope, periodScope, venueScope, matchById],
  );

  const shown = useMemo(() => selectMapEvents(scoped, def, filterId), [scoped, def, filterId]);

  const countFor = useCallback(
    (targetMapId: string, targetFilterId: string) => {
      const d = EVENT_MAPS.find((m) => m.id === targetMapId);
      if (!d) return 0;
      return selectMapEvents(scoped, d, targetFilterId).length;
    },
    [scoped],
  );

  // Drill-down from a metric: adopt the requested map + filter.
  useEffect(() => {
    if (!focus) return;
    const target = EVENT_MAPS.find((m) => m.id === focus.mapId);
    if (!target) return;
    setMapId(target.id);
    const nextFilter = target.filters.some((f) => f.id === focus.filterId)
      ? focus.filterId
      : target.filters[0]!.id;
    setFilterId(nextFilter);
    setSelectedId(null);
    setMode("map");
    const group = menuGroupFor(target.id, nextFilter);
    if (group) setOpenGroups((prev) => new Set(prev).add(group.key));
  }, [focus]);

  const matchLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const mm of matches) {
      const date = mm.kickoff_at ? new Date(mm.kickoff_at).toISOString().slice(0, 10) : "";
      m.set(mm.id, `${mm.opponent_name ?? "Opponent"}${date ? ` · ${date}` : ""}`);
    }
    return m;
  }, [matches]);

  const selectView = (nextMapId: string, nextFilterId: string) => {
    const next = EVENT_MAPS.find((m) => m.id === nextMapId) ?? EVENT_MAPS[0]!;
    setMapId(next.id);
    setFilterId(
      next.filters.some((f) => f.id === nextFilterId) ? nextFilterId : next.filters[0]!.id,
    );
    setSelectedId(null);
  };

  const selected = shown.find((e) => e.id === selectedId) ?? null;
  const selectedIndex = selected ? shown.findIndex((e) => e.id === selected.id) : -1;

  const step = useCallback(
    (delta: number) => {
      if (shown.length === 0) return;
      const base = selectedIndex < 0 ? (delta > 0 ? -1 : 0) : selectedIndex;
      const next = (base + delta + shown.length) % shown.length;
      setSelectedId(shown[next]!.id);
    },
    [shown, selectedIndex],
  );

  // Keyboard navigation is scoped to the workspace: it only fires while the
  // panel has focus, so it never steals arrow keys from the video player.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
      const active = document.activeElement;
      if (!active || !el.contains(active)) return;
      ev.preventDefault();
      step(ev.key === "ArrowRight" ? 1 : -1);
    };
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
  }, [step]);

  const openClip = (e: AnalysisEvent) => {
    setSelectedId(e.id);
    clip?.openClip(e.match_id, toOverlayEvent(e));
  };

  const hovered = shown.find((e) => e.id === hoveredId) ?? null;
  const activeId = selectedId ?? clip?.openEventId ?? null;
  const activeItemId = `${mapId}:${filterId}`;
  const activeLabel =
    EVENT_MENU.flatMap((g) => g.items).find((i) => i.id === activeItemId)?.label ??
    `${def.label} · ${def.filters.find((f) => f.id === filterId)?.label ?? ""}`;

  const eventRow = (e: AnalysisEvent) => {
    const isActive = activeId === e.id;
    return (
      <button
        key={e.id}
        type="button"
        onClick={() => openClip(e)}
        onMouseEnter={() => setHoveredId(e.id)}
        onMouseLeave={() => setHoveredId((c) => (c === e.id ? null : c))}
        className={cn(
          "flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left transition-colors",
          isActive
            ? "border-primary bg-primary/10"
            : "border-transparent bg-muted/40 hover:bg-muted",
        )}
      >
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: eventColor(e) }}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium">
            {eventTypeLabel(e)} · {outcomeLabel(e)}
          </span>
          <span className="block truncate text-[10px] text-muted-foreground">
            {minuteLabel(e)} · {periodLabel(e.period)} · {matchLabel.get(e.match_id) ?? "Match"}
          </span>
        </span>
        {hasVideoTiming(e) ? (
          <Play className="h-3 w-3 shrink-0 text-muted-foreground" />
        ) : (
          <VideoOff className="h-3 w-3 shrink-0 text-muted-foreground" />
        )}
      </button>
    );
  };

  return (
    <div
      ref={wrapRef}
      tabIndex={-1}
      className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]"
    >
      {/* LEFT — navigation, filters, scope */}
      <aside className="flex min-w-0 flex-col gap-2 rounded-lg border bg-muted/20 p-2">
        <p className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Event Maps
        </p>

        <div className="grid grid-cols-1 gap-1.5 px-1 sm:grid-cols-3 lg:grid-cols-1">
          <Select value={matchScope} onValueChange={setMatchScope}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="All matches" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All matches</SelectItem>
              {matches.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {matchLabel.get(m.id) ?? m.id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={periodScope} onValueChange={setPeriodScope}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="All periods" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All periods</SelectItem>
              <SelectItem value="first_half">1st half</SelectItem>
              <SelectItem value="second_half">2nd half</SelectItem>
            </SelectContent>
          </Select>
          <Select value={venueScope} onValueChange={setVenueScope}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Home & away" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Home &amp; away</SelectItem>
              <SelectItem value="home">Home</SelectItem>
              <SelectItem value="away">Away</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <ScrollArea className="max-h-[26rem] pr-1 lg:max-h-[34rem]">
          <div className="flex flex-col gap-1">
            {EVENT_MENU.map((g) => {
              const open = openGroups.has(g.key);
              const ownsActive = g.items.some((i) => i.id === activeItemId);
              return (
                <div key={g.key} className="rounded-md">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenGroups((prev) => {
                        const next = new Set(prev);
                        if (next.has(g.key)) next.delete(g.key);
                        else next.add(g.key);
                        return next;
                      })
                    }
                    aria-expanded={open}
                    className={cn(
                      "flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide transition-colors",
                      ownsActive
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <ChevronDown
                      className={cn("h-3.5 w-3.5 transition-transform", !open && "-rotate-90")}
                    />
                    {g.label}
                  </button>
                  {open && (
                    <div className="flex flex-col gap-0.5 pb-1 pl-2">
                      {g.items.map((i) => {
                        const active = i.id === activeItemId;
                        const n = countFor(i.mapId, i.filterId);
                        return (
                          <button
                            key={i.id}
                            type="button"
                            onClick={() => selectView(i.mapId, i.filterId)}
                            aria-pressed={active}
                            className={cn(
                              "flex items-center gap-2 rounded-md px-2 py-1 text-left text-xs transition-colors",
                              active
                                ? "bg-primary text-primary-foreground font-semibold"
                                : "text-muted-foreground hover:bg-muted hover:text-foreground",
                            )}
                          >
                            <span className="min-w-0 flex-1 truncate">{i.label}</span>
                            <span className="shrink-0 tabular-nums opacity-80">{n}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </ScrollArea>

        <div className="border-t pt-2">
          <p className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {def.label} filters
          </p>
          <div className="flex flex-wrap gap-1 px-1">
            {def.filters.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setFilterId(f.id);
                  setSelectedId(null);
                }}
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
                  f.id === filterId
                    ? "border-primary bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                {f.label}
                <span className="ml-1 tabular-nums opacity-70">
                  {selectMapEvents(scoped, def, f.id).length}
                </span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* RIGHT — analysis surface */}
      <div className="flex min-w-0 flex-col gap-2 rounded-lg border bg-card p-2.5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <div className="min-w-0">
            <h4 className="truncate text-sm font-semibold">{activeLabel}</h4>
            <p className="truncate text-[11px] text-muted-foreground">
              {shown.length} event{shown.length === 1 ? "" : "s"}
              {def.description ? ` · ${def.description}` : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2"
              disabled={shown.length === 0}
              onClick={() => step(-1)}
              aria-label="Previous event"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              {shown.length === 0 ? "0/0" : `${selectedIndex + 1}/${shown.length}`}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2"
              disabled={shown.length === 0}
              onClick={() => step(1)}
              aria-label="Next event"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant={mode === "map" ? "default" : "outline"}
              className="h-7 px-2 text-xs"
              onClick={() => setMode("map")}
            >
              <MapIcon className="mr-1 h-3.5 w-3.5" /> Map
            </Button>
            <Button
              size="sm"
              variant={mode === "clips" ? "default" : "outline"}
              className="h-7 px-2 text-xs"
              onClick={() => setMode("clips")}
            >
              <ListVideo className="mr-1 h-3.5 w-3.5" /> Video
            </Button>
          </div>
        </div>

        {shown.length === 0 ? (
          <div className="flex min-h-[12rem] flex-col items-center justify-center gap-1 rounded-md border border-dashed bg-muted/20 p-6 text-center">
            <p className="text-sm font-medium">No events found for the current filters.</p>
            <p className="text-xs text-muted-foreground">
              Try another event map, or widen the match, period or venue scope.
            </p>
          </div>
        ) : mode === "map" ? (
          <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_15rem]">
            <div className="relative mx-auto w-full max-w-[46rem] rounded-md border bg-muted/20 p-2">
              <FootballPitch
                className="h-auto w-full"
                fillColor="transparent"
                lineColor="var(--border)"
              >
                <defs>
                  <marker
                    id="pa-arrow"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="4"
                    markerHeight="4"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
                  </marker>
                </defs>
                {shown.map((e) => {
                  if (e.x_start == null || e.y_start == null) return null;
                  const x1 = px(e.x_start);
                  const y1 = py(e.y_start);
                  const color = eventColor(e);
                   const isActive = activeId === e.id;
                   // A selection dims the rest without hiding it.
                   const dim = activeId != null && !isActive ? 0.32 : 1;
                   const drawArrow = def.kind === "arrow" && e.x_end != null && e.y_end != null;
                  return (
                    <g
                      key={e.id}
                      style={{ cursor: "pointer" }}
                      onMouseEnter={() => setHoveredId(e.id)}
                      onMouseLeave={() => setHoveredId((c) => (c === e.id ? null : c))}
                      onClick={() => openClip(e)}
                    >
                      {drawArrow && (
                        <line
                          x1={x1}
                          y1={y1}
                          x2={px(e.x_end ?? e.x_start)}
                          y2={py(e.y_end ?? e.y_start)}
                          stroke={color}
                          strokeWidth={isActive ? 1.1 : 0.45}
                          strokeOpacity={isActive ? 1 : 0.75 * dim}
                          markerEnd="url(#pa-arrow)"
                        />
                      )}
                      {isActive && (
                        <circle
                          cx={x1}
                          cy={y1}
                          r={2.6}
                          fill="none"
                          stroke={color}
                          strokeWidth={0.5}
                        />
                      )}
                      {isShotAttempt(e) ? <ShotGlyph x={x1} y={y1} radius={def.kind === "point" ? 1.6 : 1.25}
                        outcome={isGoalEvent(e) ? "goal" : isShotBlocked(e) ? "blocked" : isShotOnTarget(e) ? "on_target" : isShotOutcomeKnown(e) ? "off_target" : "unknown"} /> : <circle
                        cx={x1}
                        cy={y1}
                        r={def.kind === "point" ? 1.4 : 1}
                        fill={color}
                        fillOpacity={isActive ? 1 : 0.85 * dim}
                        stroke="var(--background)"
                        strokeWidth={0.25}
                      />}
                      {/* Generous invisible hit area for touch input. */}
                      <circle cx={x1} cy={y1} r={2.4} fill="transparent" />
                    </g>
                  );
                })}
              </FootballPitch>

              {hovered && (
                <div
                  className="pointer-events-none absolute z-10 max-w-[220px] -translate-x-1/2 -translate-y-full rounded-md border bg-popover px-2 py-1.5 text-[11px] shadow-md"
                  style={{
                    left: `${hovered.x_start!}%`,
                    top: `calc(${hovered.y_start!}% - 6px)`,
                  }}
                >
                  <p className="font-semibold">{eventTypeLabel(hovered)}</p>
                  <p className="text-muted-foreground">
                    {matchLabel.get(hovered.match_id) ?? "Match"} · {minuteLabel(hovered)} ·{" "}
                    {periodLabel(hovered.period)}
                  </p>
                  <p className="text-muted-foreground">{outcomeLabel(hovered)}</p>
                  {eventAttributes(hovered).length > 0 && (
                    <p className="text-muted-foreground">{eventAttributes(hovered).join(" · ")}</p>
                  )}
                  {shotXgLabel(hovered) && (
                    <p className="font-medium tabular-nums">{shotXgLabel(hovered)}</p>
                  )}
                  {eventDistanceM(hovered) != null && (
                    <p className="tabular-nums text-muted-foreground">
                      {eventDistanceM(hovered)} m
                    </p>
                  )}
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {hasVideoTiming(hovered) ? "Click to watch clip" : "No video timestamp"}
                  </p>
                </div>
              )}
            </div>

            {/* Synced event list */}
            <div className="min-w-0">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Events
              </p>
              <ScrollArea className="max-h-[22rem] pr-1 xl:max-h-[28rem]">
                <div className="flex flex-col gap-1">
                  {shown.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No events in this scope.</p>
                  ) : (
                    shown.map(eventRow)
                  )}
                </div>
              </ScrollArea>
            </div>
          </div>
        ) : (
          <ClipPlaylist
            events={shown}
            matchLabel={matchLabel}
            toOverlayEvent={toOverlayEvent}
            activeId={selectedId}
            onActivate={setSelectedId}
          />
        )}


        {/* Contextual event card (Map mode; Video mode shows its own header) */}
        {mode === "map" && selected ? (
          <div className="flex flex-col gap-2 rounded-md border bg-muted/30 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">{eventTypeLabel(selected)}</span>
              <Badge variant="secondary" className="text-[10px]">
                {outcomeLabel(selected)}
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                {periodLabel(selected.period)}
              </Badge>
              <span className="text-xs tabular-nums text-muted-foreground">
                {minuteLabel(selected)}
              </span>
              <span className="text-xs text-muted-foreground">
                {matchLabel.get(selected.match_id) ?? "Match"}
              </span>
              {shotXgLabel(selected) && (
                <Badge variant="outline" className="text-[10px] tabular-nums">
                  {shotXgLabel(selected)}
                </Badge>
              )}
              <Button
                size="sm"
                className="ml-auto h-7 px-2 text-xs"
                onClick={() => openClip(selected)}
              >
                {hasVideoTiming(selected) ? (
                  <>
                    <Play className="mr-1 h-3.5 w-3.5" /> Watch clip
                  </>
                ) : (
                  <>
                    <VideoOff className="mr-1 h-3.5 w-3.5" /> Video unavailable
                  </>
                )}
              </Button>
            </div>
            {(pitchZoneLabel(selected.x_start, selected.y_start) ||
              pitchZoneLabel(selected.x_end, selected.y_end)) && (
              <p className="text-xs text-muted-foreground">
                {pitchZoneLabel(selected.x_start, selected.y_start) && (
                  <>From {pitchZoneLabel(selected.x_start, selected.y_start)}</>
                )}
                {pitchZoneLabel(selected.x_end, selected.y_end) && (
                  <> → to {pitchZoneLabel(selected.x_end, selected.y_end)}</>
                )}
              </p>
            )}
            {eventAttributes(selected).length > 0 && (
              <p className="text-xs text-muted-foreground">
                {eventAttributes(selected).join(" · ")}
                {eventDistanceM(selected) != null ? ` · ${eventDistanceM(selected)} m` : ""}
              </p>
            )}
            {!hasVideoTiming(selected) && (
              <p className="text-xs text-muted-foreground">
                Video unavailable for this event — it was tagged without a linked video timestamp.
              </p>
            )}
          </div>
        ) : mode === "map" ? (
          <p className="text-xs text-muted-foreground">
            Click an action on the pitch or in the list to open its video clip. Arrow keys step
            between events.
          </p>
        ) : null}
      </div>
    </div>
  );
}
