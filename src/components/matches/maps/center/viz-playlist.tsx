// Video Playlist mode for the Visualization Center.
//
// LEFT: the event playlist (exactly the events the active map draws, plus the
// playlist's own filters). RIGHT: the video player.
//
// There is NO second video synchronization system here: every clip comes from
// the shared resolver in <ClipPlayerProvider> (stored video_source_id /
// video_start_ms / video_end_ms, the session object-URL registry and the shared
// pre/post-roll padding). Events with no usable video stay in the list and
// explain why instead of breaking playback.

import { matchesVizEventFilter } from "./viz-event-filters";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  FastForward,
  ListVideo,
  Pause,
  Play,
  Repeat,
  Rewind,
  RotateCcw,
  SkipForward,
  VideoOff,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import { formatVideoTime } from "@/lib/matches/video-sync";
import { clipStatusMessage, hasVideoTiming, type ResolvedClip } from "@/lib/matches/video-clip";
import { requestVideoPlayback, seekVideo } from "@/lib/matches/video-playback";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { useClipPlayer } from "../video/clip-player-provider";

const PERIOD_LABEL: Record<string, string> = {
  first_half: "1st half",
  second_half: "2nd half",
  extra_time_first: "ET 1",
  extra_time_second: "ET 2",
};

const clock = (e: OverlayEvent) =>
  `${String(e.minute ?? 0).padStart(2, "0")}:${String(e.second ?? 0).padStart(2, "0")}`;

const eventLabel = (e: OverlayEvent) =>
  EVENT_DEF_MAP[e.event_type]?.label ?? e.event_type.replace(/_/g, " ");

/** Pitch third of the action's start point, on oriented coordinates. */
function thirdLabel(e: OverlayEvent): string | null {
  if (e.x_start == null) return null;
  if (e.x_start < 100 / 3) return "Defensive Third";
  if (e.x_start < 200 / 3) return "Middle Third";
  return "Final Third";
}

interface PlaylistFilters {
  outcome: string;
  player: string;
  period: string;
  eventType: string;
  team: string;
}

const ALL: PlaylistFilters = {
  outcome: "all",
  player: "all",
  period: "all",
  eventType: "all",
  team: "all",
};

export function VizPlaylist({
  title,
  events,
  roster,
  matchLabel,
  activeId,
  onActivate,
}: {
  /** e.g. "PASSING — PASS MAP" */
  title: string;
  /** Exactly the events the map is drawing, in map order. */
  events: OverlayEvent[];
  roster: Map<string, RosterPlayer>;
  matchLabel: string;
  activeId: string | null;
  onActivate: (id: string) => void;
}) {
  const { resolveEventClip, roll } = useClipPlayer();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [filters, setFilters] = useState<PlaylistFilters>(ALL);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [loop, setLoop] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentMs, setCurrentMs] = useState(0);

  const patch = useCallback(
    (p: Partial<PlaylistFilters>) => setFilters((prev) => ({ ...prev, ...p })),
    [],
  );

  const options = useMemo(() => {
    const outcomes = new Set<string>();
    const periods = new Set<string>();
    const types = new Set<string>();
    const teams = new Set<string>();
    const players = new Map<string, string>();
    for (const e of events) {
      if (e.outcome) outcomes.add(e.outcome);
      if (e.period) periods.add(e.period);
      types.add(e.event_type);
      teams.add(e.side === "opponent" ? "opponent" : "own");
      if (e.player_id) players.set(e.player_id, roster.get(e.player_id)?.full_name ?? "Player");
    }
    return {
      outcomes: [...outcomes].sort(),
      periods: [...periods],
      types: [...types].sort(),
      teams: [...teams],
      players: [...players.entries()].sort((a, b) => a[1].localeCompare(b[1])),
    };
  }, [events, roster]);

  const list = useMemo(
    () =>
      events.filter((e) => {
        // Same predicate the map chips use, so playlist and pitch agree.
        if (!matchesVizEventFilter(e, { outcome: filters.outcome, eventType: filters.eventType }))
          return false;
        if (filters.period !== "all" && (e.period ?? "") !== filters.period) return false;
        if (filters.player !== "all" && e.player_id !== filters.player) return false;
        if (filters.team !== "all") {
          const side = e.side === "opponent" ? "opponent" : "own";
          if (side !== filters.team) return false;
        }
        return true;
      }),
    [events, filters],
  );

  const order = useMemo(() => list.map((e) => e.id), [list]);
  const active = useMemo(() => list.find((e) => e.id === activeId) ?? null, [list, activeId]);
  const index = activeId ? order.indexOf(activeId) : -1;

  // Same resolver the map click path uses — identical event ids, identical clips.
  const clip: ResolvedClip | null = useMemo(
    () => (active ? resolveEventClip(active) : null),
    [active, resolveEventClip, roll],
  );

  const seekToStart = useCallback(() => {
    const el = videoRef.current;
    if (!el || !clip || clip.status !== "ready") return;
    setCurrentMs(seekVideo(el, clip.playStartMs));
  }, [clip]);

  const play = useCallback(async () => {
    const el = videoRef.current;
    if (!el) return;
    setError(null);
    const failure = await requestVideoPlayback(el);
    if (failure) setError(failure.message);
  }, []);

  const replay = useCallback(() => {
    seekToStart();
    void play();
  }, [play, seekToStart]);

  useEffect(() => {
    setError(null);
    const el = videoRef.current;
    if (el && clip && clip.status === "ready" && el.readyState >= 1) seekToStart();
  }, [clip, seekToStart]);

  const step = useCallback(
    (delta: 1 | -1) => {
      if (!order.length) return;
      const from = index < 0 ? (delta === 1 ? -1 : 0) : index;
      let next = from + delta;
      if (next >= order.length) next = loop ? 0 : -1;
      if (next < 0 && delta === -1) next = loop ? order.length - 1 : -1;
      const id = next >= 0 ? order[next] : undefined;
      if (id) onActivate(id);
    },
    [order, index, loop, onActivate],
  );

  const nudge = useCallback((deltaSec: number) => {
    const el = videoRef.current;
    if (!el || !Number.isFinite(el.duration)) return;
    const next = Math.min(Math.max(0, el.currentTime + deltaSec), el.duration);
    el.currentTime = next;
    setCurrentMs(Math.round(next * 1000));
  }, []);

  const onTimeUpdate = useCallback(() => {
    const el = videoRef.current;
    if (!el || !clip || clip.status !== "ready") return;
    const ms = Math.round(el.currentTime * 1000);
    setCurrentMs(ms);
    if (clip.playEndMs > 0 && ms >= clip.playEndMs) {
      el.pause();
      if (autoAdvance) step(1);
    }
  }, [clip, autoAdvance, step]);

  const playable = useMemo(() => list.filter(hasVideoTiming).length, [list]);

  return (
    <div className="@container min-w-0">
    <div className="grid min-w-0 grid-cols-1 gap-4 rounded-2xl border bg-card p-4 shadow-sm @4xl:grid-cols-[minmax(0,38fr)_minmax(0,62fr)]">
      {/* LEFT — playlist */}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ListVideo className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-xs font-semibold uppercase tracking-wide">{title}</h3>
          <Badge variant="secondary" className="h-5 tabular-nums">
            {list.length} events
          </Badge>
          <Badge variant="outline" className="h-5 tabular-nums">
            {playable} with video
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <FilterSelect
            label="Outcome"
            value={filters.outcome}
            onChange={(v) => patch({ outcome: v })}
            options={options.outcomes.map((o) => ({ value: o, label: o.replace(/_/g, " ") }))}
          />
          <FilterSelect
            label="Event"
            value={filters.eventType}
            onChange={(v) => patch({ eventType: v })}
            options={options.types.map((t) => ({
              value: t,
              label: EVENT_DEF_MAP[t]?.label ?? t.replace(/_/g, " "),
            }))}
          />
          <FilterSelect
            label="Period"
            value={filters.period}
            onChange={(v) => patch({ period: v })}
            options={options.periods.map((p) => ({ value: p, label: PERIOD_LABEL[p] ?? p }))}
          />
          <FilterSelect
            label="Player"
            value={filters.player}
            onChange={(v) => patch({ player: v })}
            options={options.players.map(([id, name]) => ({ value: id, label: name }))}
          />
          {options.teams.length > 1 && (
            <FilterSelect
              label="Team"
              value={filters.team}
              onChange={(v) => patch({ team: v })}
              options={[
                { value: "own", label: "Our actions" },
                { value: "opponent", label: "Against us" },
              ]}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={!active}
            onClick={replay}
          >
            <Play className="mr-1 h-3.5 w-3.5" /> Play selected
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={!order.length}
            onClick={() => order[0] && onActivate(order[0])}
          >
            <ListVideo className="mr-1 h-3.5 w-3.5" /> Play all
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={!order.length}
            onClick={() => step(-1)}
          >
            <ChevronLeft className="mr-1 h-3.5 w-3.5" /> Previous
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={!order.length}
            onClick={() => step(1)}
          >
            <SkipForward className="mr-1 h-3.5 w-3.5" /> Next
          </Button>
          <Button
            size="sm"
            variant={loop ? "default" : "outline"}
            className="h-7 px-2 text-xs"
            aria-pressed={loop}
            onClick={() => setLoop((v) => !v)}
          >
            <Repeat className="mr-1 h-3.5 w-3.5" /> Loop
          </Button>
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground">
            <Checkbox
              checked={autoAdvance}
              onCheckedChange={(v) => setAutoAdvance(v === true)}
              aria-label="Auto advance to next event"
            />
            Auto advance
          </label>
        </div>

        {list.length === 0 ? (
          <div className="rounded-lg border border-dashed bg-muted/20 p-6 text-center text-xs text-muted-foreground">
            No events match the current playlist filters.
          </div>
        ) : (
          <ScrollArea className="h-[26rem] rounded-lg border">
            <ol className="divide-y">
              {list.map((e, i) => {
                const name = e.player_id ? roster.get(e.player_id)?.full_name : null;
                const zone = thirdLabel(e);
                const missing = !hasVideoTiming(e);
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => onActivate(e.id)}
                      className={cn(
                        "flex w-full items-start gap-2 px-2.5 py-2 text-left transition-colors",
                        e.id === activeId ? "bg-primary/10" : "hover:bg-muted/60",
                      )}
                    >
                      <span className="w-5 shrink-0 pt-0.5 text-[11px] tabular-nums text-muted-foreground">
                        {i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold tabular-nums">{clock(e)}</span>
                          <span className="truncate text-xs font-medium">
                            {name ?? "Unassigned"}
                          </span>
                          <Badge variant="secondary" className="h-4 px-1 text-[10px] capitalize">
                            {eventLabel(e)}
                          </Badge>
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                          Match: {matchLabel}
                        </span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {zone ? `Location: ${zone}` : "Location: not recorded"}
                          {missing ? " · Video unavailable" : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </ScrollArea>
        )}
      </div>

      {/* RIGHT — player */}
      <div className="flex min-w-0 flex-col gap-2">
        {clip && clip.status === "ready" && clip.url ? (
          <video
            key={clip.url}
            ref={videoRef}
            src={clip.url}
            className="aspect-video w-full rounded-lg bg-black"
            controls
            playsInline
            preload="metadata"
            onLoadedMetadata={seekToStart}
            onTimeUpdate={onTimeUpdate}
            onPlay={() => {
              setPlaying(true);
              setError(null);
            }}
            onPause={() => setPlaying(false)}
            onEnded={() => autoAdvance && step(1)}
            onError={() => setError("This video could not be loaded — check the file or the URL")}
          />
        ) : (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/30 text-center">
            <VideoOff className="h-6 w-6 text-muted-foreground" />
            <p className="text-sm font-medium">Video unavailable</p>
            <p className="max-w-[24rem] px-4 text-xs text-muted-foreground">
              {!active
                ? "Pick an event from the playlist to load its clip."
                : clipStatusMessage(clip?.status ?? "no-timing")}
            </p>
          </div>
        )}

        {error && <p className="text-xs text-destructive">{error}</p>}

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={!clip || clip.status !== "ready"}
            onClick={() => {
              const el = videoRef.current;
              if (!el) return;
              if (el.paused) void play();
              else el.pause();
            }}
          >
            {playing ? (
              <Pause className="mr-1 h-3.5 w-3.5" />
            ) : (
              <Play className="mr-1 h-3.5 w-3.5" />
            )}
            {playing ? "Pause" : "Play"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={!clip || clip.status !== "ready"}
            onClick={() => nudge(-5)}
          >
            <Rewind className="mr-1 h-3.5 w-3.5" /> 5s
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={!clip || clip.status !== "ready"}
            onClick={() => nudge(5)}
          >
            <FastForward className="mr-1 h-3.5 w-3.5" /> 5s
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={!clip || clip.status !== "ready"}
            onClick={seekToStart}
          >
            <RotateCcw className="mr-1 h-3.5 w-3.5" /> Replay
          </Button>
          {clip && clip.status === "ready" && (
            <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
              {formatVideoTime(currentMs)} / clip {formatVideoTime(clip.playStartMs)} –{" "}
              {formatVideoTime(clip.playEndMs)}
            </span>
          )}
        </div>

        {active && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 px-2.5 py-2">
            <span className="text-sm font-semibold capitalize">{eventLabel(active)}</span>
            <Badge variant="secondary" className="text-[10px] capitalize">
              {(active.outcome ?? "").replace(/_/g, " ")}
            </Badge>
            {active.period && (
              <Badge variant="outline" className="text-[10px]">
                {PERIOD_LABEL[active.period] ?? active.period}
              </Badge>
            )}
            <span className="text-xs tabular-nums text-muted-foreground">
              {clock(active)} match time
            </span>
            <span className="text-xs text-muted-foreground">
              {index >= 0 ? `${index + 1} of ${list.length}` : ""}
            </span>
          </div>
        )}
      </div>
    </div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-7 text-xs capitalize">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all" className="text-xs">
            All
          </SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} className="text-xs capitalize">
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}
