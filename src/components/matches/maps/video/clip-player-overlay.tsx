// Phase 4 — compact clip overlay. Opens above the Visualization Center; the map
// stays mounted behind it. One media element, created only while open, reused
// while consecutive clips come from the same source.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Crosshair,
  FastForward,
  Maximize2,
  Minimize2,
  Pause,
  PenTool,
  Play,
  Rewind,
  RotateCcw,
  VideoOff,
} from "lucide-react";
import { TelestrationLayer } from "@/components/telestration/telestration-layer";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import { formatVideoTime } from "@/lib/matches/video-sync";
import { floorToMinuteSecond, videoMsToElapsedMs } from "@/lib/matches/tagging-time";
import { absoluteClockMs } from "@/lib/matches/video-sync";
import type { MatchPeriod } from "@/lib/matches/clock";
import { requestVideoPlayback, seekVideo } from "@/lib/matches/video-playback";
import {
  clipStatusMessage,
  computeClipWindow,
  type ClipRoll,
  type ResolvedClip,
} from "@/lib/matches/video-clip";
import type { RosterPlayer } from "@/components/matches/squad-picker";
import { AddToPlaylistButton } from "@/components/video-library/add-to-playlist";

const PERIOD_LABEL: Record<string, string> = {
  first_half: "1st half",
  second_half: "2nd half",
  extra_time_first: "ET 1",
  extra_time_second: "ET 2",
};

export function ClipPlayerOverlay({
  clip,
  roster,
  roll,
  onRollChange,
  onClose,
  onUpdateEventTime,
  matchId,
}: {
  clip: ResolvedClip | null;
  roster: Map<string, RosterPlayer>;
  roll: ClipRoll;
  onRollChange: (roll: ClipRoll) => void;
  onClose: () => void;
  /** Correct a mis-timed event using the current video position. */
  onUpdateEventTime?: (eventId: string, patch: Record<string, unknown>) => void;
  /** Enables "Add to playlist" for the moment being watched. */
  matchId?: string | null;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [canvasHost, setCanvasHost] = useState<HTMLDivElement | null>(null);
  const [fullWindow, setFullWindow] = useState(false);
  const [browserFullscreen, setBrowserFullscreen] = useState(false);

  useEffect(() => {
    const sync = () => setBrowserFullscreen(document.fullscreenElement === workspaceRef.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const workspace = workspaceRef.current;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => undefined);
      return;
    }
    if (workspace?.requestFullscreen) {
      const entered = await workspace.requestFullscreen().then(() => true).catch(() => false);
      if (entered) return;
    }
    setFullWindow((value) => !value);
  }, []);


  // Padding is a playback setting; recompute the window live without ever
  // touching the stored event timestamps.
  const window_ = useMemo(() => {
    if (!clip || clip.eventStartMs == null) return { playStartMs: 0, playEndMs: 0 };
    return computeClipWindow(
      clip.eventStartMs,
      clip.eventEndMs,
      roll,
      clip.source?.duration_ms ?? null,
    );
  }, [clip, roll]);

  const seekToStart = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    setCurrentMs(seekVideo(el, window_.playStartMs));
  }, [window_.playStartMs]);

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

  /** ±5 second seeking inside the loaded media (playback only). */
  const nudge = useCallback((deltaSec: number) => {
    const el = videoRef.current;
    if (!el || !Number.isFinite(el.duration)) return;
    const next = Math.min(Math.max(0, el.currentTime + deltaSec), el.duration);
    el.currentTime = next;
    setCurrentMs(Math.round(next * 1000));
  }, []);

  // Load / seek whenever the clip (or its window) changes.
  useEffect(() => {
    setError(null);
    if (!clip || clip.status !== "ready") return;
    const el = videoRef.current;
    if (!el) return;
    if (el.readyState >= 1) seekToStart();
  }, [clip, seekToStart]);

  // Auto-stop at the end of the padded window.
  const onTimeUpdate = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    const ms = Math.round(el.currentTime * 1000);
    setCurrentMs(ms);
    if (window_.playEndMs > 0 && ms >= window_.playEndMs) {
      el.pause();
      el.currentTime = window_.playEndMs / 1000;
    }
  }, [window_.playEndMs]);

  const event = clip?.event;
  const def = event ? EVENT_DEF_MAP[event.event_type] : undefined;
  const playerName = event?.player_id ? roster.get(event.player_id)?.full_name : null;
  const receiverName = event?.related_player_id
    ? roster.get(event.related_player_id)?.full_name
    : null;

  const open = !!clip;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          videoRef.current?.pause();
          onClose();
        }
      }}
    >
      <DialogContent
        ref={workspaceRef}
        className={fullWindow || browserFullscreen ? "inset-0 left-0 top-0 h-dvh max-h-dvh w-screen max-w-none translate-x-0 translate-y-0 gap-3 overflow-y-auto rounded-none p-4" : "max-w-3xl gap-3 p-4"}
      >
        <DialogHeader className="space-y-1">
          <DialogTitle className="flex flex-wrap items-center gap-2 text-sm">
            <span>{def?.label ?? event?.event_type ?? "Event"}</span>
            {event?.outcome && (
              <Badge variant="secondary" className="capitalize">
                {event.outcome.replace(/_/g, " ")}
              </Badge>
            )}
            {event?.period && (
              <Badge variant="outline">{PERIOD_LABEL[event.period] ?? event.period}</Badge>
            )}
            <span className="text-xs font-normal tabular-nums text-muted-foreground">
              {String(event?.minute ?? 0).padStart(2, "0")}:
              {String(event?.second ?? 0).padStart(2, "0")} match time
            </span>
          </DialogTitle>
          <p className="text-xs text-muted-foreground">
            {playerName ?? "Unassigned"}
            {receiverName ? ` → ${receiverName}` : ""}
            {clip?.eventStartMs != null && (
              <>
                {" · video "}
                <span className="tabular-nums">
                  {formatVideoTime(clip.eventStartMs)}
                  {clip.eventEndMs != null && clip.eventEndMs > clip.eventStartMs
                    ? ` → ${formatVideoTime(clip.eventEndMs)}`
                    : ""}
                </span>
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button size="sm" variant="outline" onClick={() => void toggleFullscreen()}>
              {fullWindow || browserFullscreen ? <Minimize2 className="mr-1 h-4 w-4" /> : <Maximize2 className="mr-1 h-4 w-4" />}
              {fullWindow || browserFullscreen ? "Exit full screen" : "Full screen"}
            </Button>
          {matchId && event && (
              <AddToPlaylistButton
                items={[
                  {
                    matchId,
                    eventId: event.id,
                    label: `${def?.label ?? event.event_type}${playerName ? ` — ${playerName}` : ""}`,
                  },
                ]}
              />
          )}
          </div>
        </DialogHeader>


        {clip && clip.status === "ready" && clip.url ? (
          <>
            <div className="relative w-full">
              <video
                key={clip.url}
                ref={videoRef}
                src={clip.url}
                className="w-full rounded-lg bg-black"
                controls
                playsInline
                preload="metadata"
                // No crossOrigin: most club video hosts send no CORS headers,
                // and requesting it makes the browser refuse the file entirely.
                onLoadedMetadata={seekToStart}
                onTimeUpdate={onTimeUpdate}
                onPlay={() => {
                  setPlaying(true);
                  setError(null);
                }}
                onPause={() => setPlaying(false)}
                onError={() =>
                  setError("This video could not be loaded — check the file or the URL")
                }
              />
              {drawing && (
                <div
                  ref={setCanvasHost}
                  className="absolute inset-0 rounded-lg"
                  // The browser's own controls stay reachable below the canvas.
                  style={{ bottom: 44 }}
                />
              )}
            </div>
            {matchId && (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant={drawing ? "default" : "outline"}
                  onClick={() => setDrawing((v) => !v)}
                >
                  <PenTool className="mr-1 h-4 w-4" />
                  {drawing ? "Close drawing tools" : "Draw on video"}
                </Button>
                {drawing && (
                  <span className="text-xs text-muted-foreground">
                    Drawings are saved against this moment — the tagged event itself never changes.
                  </span>
                )}
              </div>
            )}
            {drawing && matchId && (
              <TelestrationLayer
                videoRef={videoRef}
                canvasHost={canvasHost}
                matchId={matchId}
                eventId={event?.id ?? null}
                period={event?.period ?? null}
                eventLabel={`${def?.label ?? event?.event_type ?? "moment"}-${event?.minute ?? 0}`}
              />
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const el = videoRef.current;
                  if (!el) return;
                  if (el.paused) void play();
                  else el.pause();
                }}
              >
                {playing ? <Pause className="mr-1 h-4 w-4" /> : <Play className="mr-1 h-4 w-4" />}
                {playing ? "Pause" : "Play"}
              </Button>
              <Button size="sm" variant="outline" onClick={replay}>
                <RotateCcw className="mr-1 h-4 w-4" /> Replay event
              </Button>
              <Button size="sm" variant="outline" onClick={() => nudge(-5)}>
                <Rewind className="mr-1 h-4 w-4" /> 5s
              </Button>
              <Button size="sm" variant="outline" onClick={() => nudge(5)}>
                <FastForward className="mr-1 h-4 w-4" /> 5s
              </Button>
              <span className="text-xs tabular-nums text-muted-foreground">
                {formatVideoTime(currentMs)} / clip {formatVideoTime(window_.playStartMs)} –{" "}
                {formatVideoTime(window_.playEndMs)}
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <RollSlider
                label="Pre-roll"
                valueMs={roll.preRollMs}
                onChange={(ms) => onRollChange({ ...roll, preRollMs: ms })}
              />
              <RollSlider
                label="Post-roll"
                valueMs={roll.postRollMs}
                onChange={(ms) => onRollChange({ ...roll, postRollMs: ms })}
              />
            </div>
            {onUpdateEventTime && clip.event && clip.source && (
              <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-2">
                <span className="text-xs text-muted-foreground">
                  Wrong moment? Set this event to the video position you are watching.
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const el = videoRef.current;
                    const ev = clip.event;
                    if (!el || !ev || !Number.isFinite(el.currentTime)) return;
                    const videoMs = Math.max(0, Math.round(el.currentTime * 1000));
                    const period = (ev.period ?? "first_half") as MatchPeriod;
                    const offset = clip.source?.clock_offset_ms ?? 0;
                    const elapsedMs = videoMsToElapsedMs(videoMs, offset, period);
                    const { minute, second } = floorToMinuteSecond(elapsedMs, period);
                    const durationMs =
                      ev.video_start_ms != null && ev.video_end_ms != null
                        ? Math.max(0, ev.video_end_ms - ev.video_start_ms)
                        : 0;
                    onUpdateEventTime(ev.id, {
                      minute,
                      second,
                      clock_ms: absoluteClockMs(period, elapsedMs),
                      video_source_id: clip.source?.id ?? null,
                      video_start_ms: videoMs,
                      video_end_ms: videoMs + durationMs,
                    });
                  }}
                >
                  <Crosshair className="mr-1 h-4 w-4" /> Set event time to current position
                </Button>
              </div>
            )}
            {error && <p className="text-xs text-destructive">{error}</p>}
          </>
        ) : (
          <div className="rounded-lg border border-dashed bg-muted/30 p-8 text-center">
            <VideoOff className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
            <p className="text-sm font-medium">Video unavailable</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {clip ? clipStatusMessage(clip.status) : ""}
            </p>
            {clip?.source?.kind === "local_file" && clip.source.file_name && (
              <p className="mt-1 text-xs text-muted-foreground">
                Expected file: {clip.source.file_name} — re-attach it in the Tagging Workspace video
                widget.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function RollSlider({
  label,
  valueMs,
  onChange,
}: {
  label: string;
  valueMs: number;
  onChange: (ms: number) => void;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="tabular-nums">{(valueMs / 1000).toFixed(1)}s</span>
      </div>
      <Slider
        value={[valueMs]}
        min={0}
        max={10000}
        step={500}
        onValueChange={(v) => onChange(v[0] ?? 0)}
      />
    </div>
  );
}
