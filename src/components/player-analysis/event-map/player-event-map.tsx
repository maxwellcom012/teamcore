// Player Analysis — interactive event map.
//
// Draws the player's ACTUAL event rows (never aggregated metrics) on the shared
// FootballPitch, using the events already oriented + filtered by the analysis
// engine, so map counts always equal the table/radar scope. Clicking any marker
// opens the shared clip player (Tagging Workspace architecture) at the stored
// event timestamp; nothing here computes or rewrites video time.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Play, VideoOff } from "lucide-react";

import { FootballPitch } from "@/components/dashboard/football/FootballPitch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  EVENT_MAPS,
  eventAttributes,
  eventDistanceM,
  selectMapEvents,
  type AnalysisEvent,
  type AnalysisMatch,
  type EventMapDefinition,
} from "@/lib/player-analysis";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import { calculateShotXG, type XgEvent } from "@/lib/analytics/xg";
import { isShotAttempt } from "@/lib/matches/outcome-classification";
import { useMultiMatchClip } from "@/components/matches/maps/video/multi-match-clip-provider";
import {
  eventColor,
  eventTypeLabel,
  minuteLabel,
  outcomeLabel,
  periodLabel,
} from "./event-map-marker";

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
  const [mapId, setMapId] = useState<string>(EVENT_MAPS[0]!.id);
  const [filterId, setFilterId] = useState<string>(EVENT_MAPS[0]!.filters[0]!.id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const def: EventMapDefinition = useMemo(
    () => EVENT_MAPS.find((m) => m.id === mapId) ?? EVENT_MAPS[0]!,
    [mapId],
  );

  const shown = useMemo(() => selectMapEvents(events, def, filterId), [events, def, filterId]);

  // Drill-down from a metric: adopt the requested map + filter.
  useEffect(() => {
    if (!focus) return;
    const target = EVENT_MAPS.find((m) => m.id === focus.mapId);
    if (!target) return;
    setMapId(target.id);
    setFilterId(
      target.filters.some((f) => f.id === focus.filterId)
        ? focus.filterId
        : target.filters[0]!.id,
    );
    setSelectedId(null);
  }, [focus]);

  const matchLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const mm of matches) {
      const date = mm.kickoff_at ? new Date(mm.kickoff_at).toISOString().slice(0, 10) : "";
      m.set(mm.id, `${mm.opponent_name ?? "Opponent"}${date ? ` · ${date}` : ""}`);
    }
    return m;
  }, [matches]);

  const selectMap = (id: string) => {
    const next = EVENT_MAPS.find((m) => m.id === id) ?? EVENT_MAPS[0]!;
    setMapId(next.id);
    setFilterId(next.filters[0]!.id);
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

  // Keyboard navigation is scoped to the map card: it only fires while the
  // card has focus, so it never steals arrow keys from the video player.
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
  const activeId = clip?.openEventId ?? selectedId;

  return (
    <div ref={wrapRef} className="flex flex-col gap-3" tabIndex={-1}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Event Maps
        </p>
        <div className="ml-auto flex flex-wrap gap-1">
          {EVENT_MAPS.map((m) => (
            <Button
              key={m.id}
              size="sm"
              variant={m.id === mapId ? "default" : "outline"}
              className="h-7 px-2 text-xs"
              onClick={() => selectMap(m.id)}
            >
              {m.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        {def.filters.map((f) => {
          const n = selectMapEvents(events, def, f.id).length;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setFilterId(f.id);
                setSelectedId(null);
              }}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                f.id === filterId
                  ? "border-primary bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {f.label}
              <span className="ml-1 tabular-nums opacity-70">{n}</span>
            </button>
          );
        })}
      </div>

      <div className="relative rounded-md border bg-muted/20 p-2">
        <FootballPitch className="h-auto w-full" fillColor="transparent" lineColor="var(--border)">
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
            const x1 = px(e.x_start!);
            const y1 = py(e.y_start!);
            const color = eventColor(e);
            const isActive = activeId === e.id;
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
                    x2={px(e.x_end!)}
                    y2={py(e.y_end!)}
                    stroke={color}
                    strokeWidth={isActive ? 1.1 : 0.45}
                    strokeOpacity={isActive ? 1 : 0.75}
                    markerEnd="url(#pa-arrow)"
                  />
                )}
                {isActive && (
                  <circle cx={x1} cy={y1} r={2.6} fill="none" stroke={color} strokeWidth={0.5} />
                )}
                <circle
                  cx={x1}
                  cy={y1}
                  r={def.kind === "point" ? 1.4 : 1}
                  fill={color}
                  fillOpacity={isActive ? 1 : 0.85}
                  stroke="var(--background)"
                  strokeWidth={0.25}
                />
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
              left: `calc(${(hovered.x_start! / 100) * 100}% )`,
              top: `calc(${(hovered.y_start! / 100) * 100}% - 6px)`,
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

      {/* Contextual event card */}
      {selected ? (
        <div className="flex flex-col gap-2 rounded-md border bg-card/60 p-2.5">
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
            <span className="ml-auto flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2"
                onClick={() => step(-1)}
                aria-label="Previous event"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {selectedIndex + 1}/{shown.length}
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2"
                onClick={() => step(1)}
                aria-label="Next event"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
              <Button size="sm" className="h-7 px-2 text-xs" onClick={() => openClip(selected)}>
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
            </span>
          </div>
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
      ) : (
        <p className="text-xs text-muted-foreground">
          {shown.length === 0
            ? "No events of this type in the current filter scope."
            : "Click an action on the pitch to open its video clip. Arrow keys step between events."}
        </p>
      )}
    </div>
  );
}
