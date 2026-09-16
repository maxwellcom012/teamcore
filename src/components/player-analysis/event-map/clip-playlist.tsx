// Player Analysis — Video Mode for the Event Maps workspace (Phase 2).
//
// Inline video player + playlist over the SAME event scope the map shows.
// No new timing system: clips are resolved with the shared `resolveClip`
// (stored video_source_id / video_start_ms / video_end_ms), the shared
// session object-URL registry and the shared `computeClipWindow` padding.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ChevronDown,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  VideoOff,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { listVideoSources } from "@/lib/match-video.functions";
import { getSessionVideoUrl } from "@/components/matches/tagging/video/video-session-urls";
import {
  DEFAULT_CLIP_ROLL,
  clipStatusMessage,
  resolveClip,
  type ResolvedClip,
} from "@/lib/matches/video-clip";
import { formatVideoTime } from "@/lib/matches/video-sync";
import type { VideoSourceRow } from "@/lib/matches/video-sync";
import { requestVideoPlayback, seekVideo } from "@/lib/matches/video-playback";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { AnalysisEvent } from "@/lib/player-analysis";
import { eventAttributes } from "@/lib/player-analysis";
import { eventColor, eventTypeLabel, minuteLabel, outcomeLabel, periodLabel } from "./event-map-marker";

const hasVideoTiming = (e: AnalysisEvent) =>
  typeof e.video_start_ms === "number" && Number.isFinite(e.video_start_ms);

export function ClipPlaylist({
  events,
  matchLabel,
  toOverlayEvent,
  activeId,
  onActivate,
}: {
  /** Exactly the events the map shows — same filters, same order. */
  events: AnalysisEvent[];
  matchLabel: Map<string, string>;
  toOverlayEvent: (e: AnalysisEvent) => OverlayEvent;
  activeId: string | null;
  onActivate: (id: string) => void;
}) {
  const qc = useQueryClient();
  const fetchSources = useServerFn(listVideoSources);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [autoNext, setAutoNext] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [clip, setClip] = useState<ResolvedClip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [queueIds, setQueueIds] = useState<string[] | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  const active = events.find((e) => e.id === activeId) ?? null;

  /** Playback order: the custom queue when one is armed, else everything. */
  const order = useMemo(() => {
    const ids = queueIds?.filter((id) => events.some((e) => e.id === id));
    if (ids && ids.length > 0) return ids;
    return events.map((e) => e.id);
  }, [queueIds, events]);

  // Resolve the active event through the shared resolver (sources lazily
  // fetched per match and cached by react-query).
  useEffect(() => {
    if (!active) {
      setClip(null);
      return;
    }
    let cancelled = false;
    const overlay = toOverlayEvent(active);
    setError(null);
    if (!hasVideoTiming(active)) {
      setClip(resolveClip({ event: overlay, sources: [], sessionUrl: () => null }));
      return;
    }
    void (async () => {
      let sources: VideoSourceRow[] = [];
      try {
        sources = (await qc.fetchQuery({
          queryKey: ["match-video-sources", active.match_id] as const,
          queryFn: () => fetchSources({ data: { matchId: active.match_id } }),
          staleTime: 60_000,
        })) as unknown as VideoSourceRow[];
      } catch {
        sources = [];
      }
      if (cancelled) return;
      setClip(
        resolveClip({
          event: overlay,
          sources,
          sessionUrl: (s) => getSessionVideoUrl(s.match_id, s.period),
          roll: DEFAULT_CLIP_ROLL,
        }),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [active, qc, fetchSources, toOverlayEvent]);

  const seekToStart = useCallback(() => {
    const el = videoRef.current;
    if (!el || !clip || clip.status !== "ready") return;
    seekVideo(el, clip.playStartMs);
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
    const el = videoRef.current;
    if (!el || !clip || clip.status !== "ready") return;
    if (el.readyState >= 1) seekToStart();
  }, [clip, seekToStart]);

  const playNext = useCallback(() => {
    if (!activeId) return;
    const i = order.indexOf(activeId);
    const next = order[i + 1];
    if (next) onActivate(next);
  }, [activeId, order, onActivate]);

  const onTimeUpdate = useCallback(() => {
    const el = videoRef.current;
    if (!el || !clip || clip.status !== "ready") return;
    const ms = Math.round(el.currentTime * 1000);
    if (clip.playEndMs > 0 && ms >= clip.playEndMs) {
      el.pause();
      if (autoNext) playNext();
    }
  }, [clip, autoNext, playNext]);

  /** Match-grouped rows, preserving the incoming event order. */
  const groups = useMemo(() => {
    const byMatch = new Map<string, AnalysisEvent[]>();
    for (const e of events) {
      const arr = byMatch.get(e.match_id);
      if (arr) arr.push(e);
      else byMatch.set(e.match_id, [e]);
    }
    return [...byMatch.entries()];
  }, [events]);

  const togglePick = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const startQueue = (ids: string[]) => {
    if (ids.length === 0) return;
    setQueueIds(ids);
    onActivate(ids[0]!);
  };

  const playable = events.filter(hasVideoTiming).length;

  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
      {/* PLAYER */}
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
            onEnded={() => autoNext && playNext()}
            onError={() => setError("This video could not be loaded — check the file or the URL")}
          />
        ) : (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-lg border bg-muted/30 text-center">
            <VideoOff className="h-6 w-6 text-muted-foreground" />
            <p className="max-w-[22rem] px-4 text-xs text-muted-foreground">
              {!active
                ? "Pick an event from the playlist to load its clip."
                : clip
                  ? clipStatusMessage(clip.status) || "Loading clip…"
                  : "Loading clip…"}
            </p>
          </div>
        )}

        {error && <p className="text-xs text-destructive">{error}</p>}

        <div className="flex flex-wrap items-center gap-2">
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
            {playing ? <Pause className="mr-1 h-3.5 w-3.5" /> : <Play className="mr-1 h-3.5 w-3.5" />}
            {playing ? "Pause" : "Play"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={!clip || clip.status !== "ready"}
            onClick={replay}
          >
            <RotateCcw className="mr-1 h-3.5 w-3.5" /> Replay
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            disabled={!activeId || order.indexOf(activeId) >= order.length - 1}
            onClick={playNext}
          >
            <SkipForward className="mr-1 h-3.5 w-3.5" /> Next
          </Button>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
            <Checkbox
              checked={autoNext}
              onCheckedChange={(v) => setAutoNext(v === true)}
              aria-label="Auto play next clip"
            />
            Auto play next clip
          </label>
          <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
            {playable}/{events.length} with video
          </span>
        </div>

        {/* Active event context */}
        {active && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 px-2.5 py-2">
            <span className="text-sm font-semibold">{eventTypeLabel(active)}</span>
            <Badge variant="secondary" className="text-[10px]">
              {outcomeLabel(active)}
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              {periodLabel(active.period)}
            </Badge>
            <span className="text-xs tabular-nums text-muted-foreground">
              {minuteLabel(active)}
            </span>
            <span className="text-xs text-muted-foreground">
              {matchLabel.get(active.match_id) ?? "Match"}
            </span>
            {eventAttributes(active).length > 0 && (
              <span className="text-xs text-muted-foreground">
                {eventAttributes(active).join(" · ")}
              </span>
            )}
            {clip?.eventStartMs != null && (
              <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
                video {formatVideoTime(clip.eventStartMs)}
              </span>
            )}
          </div>
        )}
      </div>

      {/* PLAYLIST */}
      <div className="flex min-w-0 flex-col gap-2 rounded-lg border bg-muted/20 p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Playlist
          </p>
          <span className="text-[10px] tabular-nums text-muted-foreground">
            {events.length} events
          </span>
          {queueIds && queueIds.length > 0 && (
            <Badge variant="outline" className="text-[10px]">
              queue {queueIds.length}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[11px]"
            disabled={events.length === 0}
            onClick={() => {
              setQueueIds(null);
              if (events[0]) onActivate(events[0].id);
            }}
          >
            <Play className="mr-1 h-3 w-3" /> Play all
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[11px]"
            disabled={picked.size === 0}
            onClick={() => startQueue(events.filter((e) => picked.has(e.id)).map((e) => e.id))}
          >
            <ListChecks className="mr-1 h-3 w-3" /> Play selected ({picked.size})
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-[11px]"
            disabled={picked.size === 0 && !queueIds}
            onClick={() => {
              setPicked(new Set());
              setQueueIds(null);
            }}
          >
            <X className="mr-1 h-3 w-3" /> Clear
          </Button>
        </div>

        <ScrollArea className="max-h-[24rem] pr-1 lg:max-h-[30rem]">
          <div className="flex flex-col gap-1.5">
            {events.length === 0 && (
              <p className="text-xs text-muted-foreground">No events in this scope.</p>
            )}
            {groups.map(([matchId, rows]) => {
              const open = !collapsed.has(matchId);
              return (
                <div key={matchId} className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() =>
                      setCollapsed((prev) => {
                        const next = new Set(prev);
                        if (next.has(matchId)) next.delete(matchId);
                        else next.add(matchId);
                        return next;
                      })
                    }
                    className="flex items-center gap-1 rounded px-1 py-0.5 text-left text-[11px] font-semibold text-muted-foreground hover:text-foreground"
                  >
                    <ChevronDown
                      className={cn("h-3 w-3 transition-transform", !open && "-rotate-90")}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      vs {matchLabel.get(matchId) ?? "Match"}
                    </span>
                    <span className="tabular-nums opacity-70">{rows.length}</span>
                  </button>
                  {open &&
                    rows.map((e) => {
                      const isActive = activeId === e.id;
                      const queued = !!queueIds?.includes(e.id);
                      const attrs = eventAttributes(e);
                      return (
                        <div
                          key={e.id}
                          className={cn(
                            "flex items-center gap-1.5 rounded-md border px-1.5 py-1 transition-colors",
                            isActive
                              ? "border-primary bg-primary/10"
                              : queued
                                ? "border-primary/30 bg-muted/40"
                                : "border-transparent bg-muted/30 hover:bg-muted",
                          )}
                        >
                          <Checkbox
                            checked={picked.has(e.id)}
                            onCheckedChange={() => togglePick(e.id)}
                            aria-label={`Select ${eventTypeLabel(e)} at ${minuteLabel(e)}`}
                            className="shrink-0"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setQueueIds(null);
                              onActivate(e.id);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                          >
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: eventColor(e) }}
                              aria-hidden
                            />
                            <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                              {minuteLabel(e)}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-[11px] font-medium">
                              {eventTypeLabel(e)} · {outcomeLabel(e)}
                              {attrs.length > 0 && (
                                <span className="ml-1 font-normal text-muted-foreground">
                                  {attrs[0]}
                                </span>
                              )}
                            </span>
                            {hasVideoTiming(e) ? (
                              <Play className="h-3 w-3 shrink-0 text-muted-foreground" />
                            ) : (
                              <VideoOff className="h-3 w-3 shrink-0 text-muted-foreground" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
