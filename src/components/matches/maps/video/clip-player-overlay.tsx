import { trackActivity } from "@/lib/activity/tracker";
// Phase 4 — compact clip overlay. Opens above the Visualization Center; the map
// stays mounted behind it.
//
// Playback architecture: ONE media element per overlay instance, created once
// and kept alive for the lifetime of the page. Closing the dialog parks the
// element in a hidden keep-alive container instead of destroying it, so opening
// another event from the same file only moves `currentTime` — no new media
// connection, no decoder rebuild, no load(). All seek orchestration lives in
// VideoSeekController (request tokens + recoverable/fatal error split).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Crosshair,
  FastForward,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Rewind,
  RotateCcw,
  VideoOff,
} from "lucide-react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { EVENT_DEF_MAP } from "@/lib/matches/event-schema";
import { formatVideoTime } from "@/lib/matches/video-sync";
import { floorToMinuteSecond, videoMsToElapsedMs } from "@/lib/matches/tagging-time";
import { absoluteClockMs } from "@/lib/matches/video-sync";
import type { MatchPeriod } from "@/lib/matches/clock";
import { requestVideoPlayback } from "@/lib/matches/video-playback";
import { VideoSeekController } from "@/lib/matches/video-seek-controller";
import { ClipPlaybackBoundary, clampPlaybackMs } from "@/lib/matches/clip-playback-boundary";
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

const VIDEO_CLASS = "w-full rounded-lg bg-black";

export function ClipPlayerOverlay({
  clip,
  roster,
  roll,
  onRollChange,
  onClose,
  onUpdateEventTime,
  matchId,
  trim,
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
  /** Playlist-only visual start/end editing. Never touches tagged timing. */
  trim?: {
    startMs: number | null;
    endMs: number | null;
    onSave: (startMs: number, endMs: number) => Promise<void>;
    onReset?: () => Promise<void>;
  };
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const keepAliveRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<VideoSeekController | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const boundaryRef = useRef(new ClipPlaybackBoundary());
  const [error, setError] = useState<string | null>(null);
  const [fullWindow, setFullWindow] = useState(false);
  const [browserFullscreen, setBrowserFullscreen] = useState(false);

  const open = !!clip;

  const clipEventId = (clip?.event as { id?: string } | undefined)?.id ?? null;
  useEffect(() => {
    if (!clipEventId) return;
    trackActivity({
      eventType: "clip_opened",
      entityType: "match_event",
      entityId: clipEventId,
      matchId: matchId ?? null,
      metadata: { period: (clip?.event as { period?: string } | undefined)?.period ?? null },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipEventId]);

  /** Long-lived media element + its hidden parking spot. */
  const ensureVideo = useCallback((): HTMLVideoElement | null => {
    if (typeof document === "undefined") return null;
    if (!videoRef.current) {
      const el = document.createElement("video");
      el.className = VIDEO_CLASS;
      // App controls only: no native player, download menu, PiP or casting.
      el.controls = false;
      el.setAttribute("controlsList", "nodownload noplaybackrate noremoteplayback");
      el.disablePictureInPicture = true;
      el.disableRemotePlayback = true;
      el.addEventListener("contextmenu", (e) => e.preventDefault());
      el.playsInline = true;
      // Metadata only until an analyst actually asks for a clip; the seek
      // controller widens this to "auto" so the target range buffers.
      el.preload = "metadata";
      // No crossOrigin: most club video hosts send no CORS headers, and
      // requesting it makes the browser refuse the file entirely.
      videoRef.current = el;
    }
    if (!keepAliveRef.current) {
      const park = document.createElement("div");
      park.style.display = "none";
      park.setAttribute("data-clip-player-keepalive", "true");
      document.body.appendChild(park);
      keepAliveRef.current = park;
    }
    return videoRef.current;
  }, []);

  useEffect(() => {
    ensureVideo();
    return () => {
      const el = videoRef.current;
      if (el) {
        el.pause();
        el.removeAttribute("src");
        el.remove();
      }
      keepAliveRef.current?.remove();
      videoRef.current = null;
      keepAliveRef.current = null;
      controllerRef.current = null;
    };
  }, [ensureVideo]);

  /** Mounts the persistent element into the open dialog. */
  const slotRef = useCallback(
    (node: HTMLDivElement | null) => {
      const el = ensureVideo();
      if (!node || !el) return;
      if (el.parentElement !== node) node.appendChild(el);
    },
    [ensureVideo],
  );

  // Park the element (still in the document, so buffers and the connection
  // survive) whenever the dialog is closed.
  useEffect(() => {
    if (open) return;
    const el = videoRef.current;
    const park = keepAliveRef.current;
    if (!el || !park) return;
    el.pause();
    if (el.parentElement !== park) park.appendChild(el);
  }, [open]);

  const controller = useCallback((): VideoSeekController | null => {
    const el = ensureVideo();
    if (!el) return null;
    if (!controllerRef.current) {
      controllerRef.current = new VideoSeekController(el, { preloadOnDemand: "auto" });
    }
    return controllerRef.current;
  }, [ensureVideo]);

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
  const savedStartMs = trim?.startMs ?? null;
  const savedEndMs = trim?.endMs ?? null;
  const window_ = useMemo(() => {
    if (savedStartMs != null && savedEndMs != null && savedEndMs > savedStartMs) {
      return { playStartMs: savedStartMs, playEndMs: savedEndMs };
    }
    if (!clip || clip.eventStartMs == null) return { playStartMs: 0, playEndMs: 0 };
    return computeClipWindow(
      clip.eventStartMs,
      clip.eventEndMs,
      roll,
      clip.source?.duration_ms ?? null,
    );
  }, [clip, roll, savedStartMs, savedEndMs]);

  // Visual in/out editing (playlist-only). Draft follows the window on open.
  const trimming = !!trim;
  const [draftIn, setDraftIn] = useState<number | null>(null);
  const [draftOut, setDraftOut] = useState<number | null>(null);
  const [savingTrim, setSavingTrim] = useState(false);
  useEffect(() => {
    if (!clip) return;
    setDraftIn(window_.playStartMs);
    setDraftOut(window_.playEndMs);
    boundaryRef.current.release();
  }, [clip, window_.playStartMs, window_.playEndMs]);

  const clipUrl = clip?.status === "ready" ? clip.url : null;
  const playStartMs = window_.playStartMs;

  /** Seek to the event moment through the controller (never reloads). */
  const runSeek = useCallback(
    async (autoplay: boolean) => {
      const ctl = controller();
      if (!ctl || !clipUrl) return;
      setError(null);
      boundaryRef.current.arm(trimming ? 0 : window_.playEndMs);
      const outcome = await ctl.requestSeek({ url: clipUrl, targetMs: playStartMs, autoplay });
      if (outcome.status === "error") setError(outcome.message);
      else if (outcome.status !== "stale") setCurrentMs(outcome.positionMs);
    },
    [controller, clipUrl, playStartMs, trimming, window_.playEndMs],
  );

  // One effect per event click: the newest request cancels the previous one.
  useEffect(() => {
    if (!clipUrl) return;
    void runSeek(false);
  }, [clipUrl, playStartMs, runSeek]);

  const play = useCallback(async () => {
    const el = videoRef.current;
    if (!el) return;
    setError(null);
    boundaryRef.current.resume(Math.round(el.currentTime * 1000));
    const failure = await requestVideoPlayback(el);
    if (failure) setError(failure.message);
  }, []);

  const replay = useCallback(() => {
    void runSeek(true);
  }, [runSeek]);

  /** Manual seeks release automatic clip/selection stopping, not saved timing. */
  const seekManually = useCallback((targetMs: number) => {
    const el = videoRef.current;
    if (!el || !Number.isFinite(el.duration)) return;
    controllerRef.current?.cancelPending();
    boundaryRef.current.release();
    const next = clampPlaybackMs(targetMs, el.duration * 1000);
    el.currentTime = next / 1000;
    setCurrentMs(Math.round(next));
  }, []);

  const nudge = useCallback((deltaSec: number) => {
    const el = videoRef.current;
    if (el) seekManually((el.currentTime + deltaSec) * 1000);
  }, [seekManually]);

  // Media element listeners — attached once to the persistent element.

  useEffect(() => {
    const el = ensureVideo();
    if (!el) return;
    const onTimeUpdate = () => {
      const ms = Math.round(el.currentTime * 1000);
      setCurrentMs(ms);
      const end = boundaryRef.current.stopAt(ms);
      if (end != null) {
        el.pause();
        el.currentTime = end / 1000;
        setCurrentMs(end);
      }
    };
    const onDurationChange = () => {
      setDurationMs(Number.isFinite(el.duration) ? Math.round(el.duration * 1000) : 0);
    };
    const onEmptied = () => setDurationMs(0);
    const onPlay = () => {
      setPlaying(true);
      setError(null);
      controllerRef.current?.markPlaying();
    };
    const onPause = () => {
      setPlaying(false);
      controllerRef.current?.markPaused();
    };
    const onError = () => {
      const verdict =
        controllerRef.current?.handleMediaError(el.error?.code) ?? { fatal: false, message: null };
      // Recoverable aborts / interrupted seeks keep the position untouched and
      // never call load().
      if (verdict.fatal && verdict.message) setError(verdict.message);
    };
    el.addEventListener("timeupdate", onTimeUpdate);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("error", onError);
    el.addEventListener("loadedmetadata", onDurationChange);
    el.addEventListener("durationchange", onDurationChange);
    el.addEventListener("emptied", onEmptied);
    onDurationChange();
    return () => {
      el.removeEventListener("timeupdate", onTimeUpdate);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("error", onError);
      el.removeEventListener("loadedmetadata", onDurationChange);
      el.removeEventListener("durationchange", onDurationChange);
      el.removeEventListener("emptied", onEmptied);
    };
  }, [ensureVideo]);

  const event = clip?.event;
  const sequenceCtx =
    (event as { __sequence?: { label: string } } | undefined)?.__sequence ?? null;
  const def = event ? EVENT_DEF_MAP[event.event_type] : undefined;
  const playerName = event?.player_id ? roster.get(event.player_id)?.full_name : null;
  const receiverName = event?.related_player_id
    ? roster.get(event.related_player_id)?.full_name
    : null;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          videoRef.current?.pause();
          controllerRef.current?.cancelPending();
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
                  sequenceCtx && clip
                    ? {
                        kind: "sequence" as const,
                        matchId,
                        eventId: event.id,
                        label: sequenceCtx.label,
                        // The exact window watched: whole sequence + padding.
                        startMs: Math.round(clip.playStartMs),
                        endMs: Math.round(clip.playEndMs),
                      }
                    : {
                        matchId,
                        eventId: event.id,
                        label: `${def?.label ?? event.event_type}${playerName ? ` — ${playerName}` : ""}`,
                      },
                ]}
                label={sequenceCtx ? "Add full sequence to playlist" : undefined}
              />
          )}
          </div>
        </DialogHeader>


        {clip && clip.status === "ready" && clip.url ? (
          <>
            {/* The persistent media element is appended here while open. */}
            <div className="relative w-full" ref={slotRef} />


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
              <Button size="sm" variant="outline" aria-label="Back 5 seconds" onClick={() => nudge(-5)}>
                <Rewind className="mr-1 h-4 w-4" /> 5s
              </Button>
              <Button size="sm" variant="outline" aria-label="Forward 5 seconds" onClick={() => nudge(5)}>
                <FastForward className="mr-1 h-4 w-4" /> 5s
              </Button>
              <span className="text-xs tabular-nums text-muted-foreground">
                {formatVideoTime(currentMs)} / clip {formatVideoTime(window_.playStartMs)} –{" "}
                {formatVideoTime(window_.playEndMs)}
              </span>
            </div>
            <div className="space-y-1.5">
              <Slider
                aria-label="Video position"
                min={0}
                max={Math.max(1, durationMs)}
                step={100}
                disabled={durationMs <= 0}
                value={[Math.min(currentMs, Math.max(1, durationMs))]}
                onValueChange={(value) => seekManually(value[0] ?? 0)}
              />
              <div className="flex justify-between text-xs tabular-nums text-muted-foreground">
                <span>{formatVideoTime(currentMs)}</span>
                <span>{formatVideoTime(durationMs)}</span>
              </div>
            </div>
            {trim && (
              <TrimPanel
                currentMs={currentMs}
                durationMs={
                  videoRef.current && Number.isFinite(videoRef.current.duration)
                    ? Math.round(videoRef.current.duration * 1000)
                    : clip.source?.duration_ms ?? null
                }
                inMs={draftIn}
                outMs={draftOut}
                saving={savingTrim}
                hasSaved={savedStartMs != null && savedEndMs != null}
                onSeek={seekManually}
                onStep={(delta) => {
                  const el = videoRef.current;
                  if (!el) return;
                  el.pause();
                  seekManually(el.currentTime * 1000 + delta);
                }}
                onSetIn={() => {
                  const ms = Math.round((videoRef.current?.currentTime ?? 0) * 1000);
                  setDraftIn(ms);
                  if (draftOut != null && draftOut <= ms) setDraftOut(ms + 5000);
                }}
                onSetOut={() => {
                  const ms = Math.round((videoRef.current?.currentTime ?? 0) * 1000);
                  setDraftOut(ms);
                  if (draftIn != null && draftIn >= ms) setDraftIn(Math.max(0, ms - 5000));
                }}
                onPlaySelection={() => {
                  const el = videoRef.current;
                  if (!el || draftIn == null || draftOut == null) return;
                  controllerRef.current?.cancelPending();
                  boundaryRef.current.arm(draftOut);
                  el.currentTime = draftIn / 1000;
                  void play();
                }}
                onSave={async () => {
                  if (draftIn == null || draftOut == null || draftOut <= draftIn) return;
                  setSavingTrim(true);
                  try {
                    await trim.onSave(draftIn, draftOut);
                  } finally {
                    setSavingTrim(false);
                  }
                }}
                onReset={
                  trim.onReset
                    ? async () => {
                        setSavingTrim(true);
                        try {
                          await trim.onReset?.();
                        } finally {
                          setSavingTrim(false);
                        }
                      }
                    : undefined
                }
              />
            )}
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

function TrimPanel({
  currentMs,
  durationMs,
  inMs,
  outMs,
  saving,
  hasSaved,
  onSeek,
  onStep,
  onSetIn,
  onSetOut,
  onPlaySelection,
  onSave,
  onReset,
}: {
  currentMs: number;
  durationMs: number | null;
  inMs: number | null;
  outMs: number | null;
  saving: boolean;
  hasSaved: boolean;
  onSeek: (ms: number) => void;
  onStep: (deltaMs: number) => void;
  onSetIn: () => void;
  onSetOut: () => void;
  onPlaySelection: () => void;
  onSave: () => void | Promise<void>;
  onReset?: () => void | Promise<void>;
}) {
  // Zoomed timeline: 60s around the selection so small moves are visible.
  const centre = inMs != null && outMs != null ? (inMs + outMs) / 2 : currentMs;
  const span = Math.max(60000, inMs != null && outMs != null ? (outMs - inMs) * 2 : 0);
  let lo = Math.max(0, centre - span / 2);
  let hi = lo + span;
  if (durationMs && hi > durationMs) {
    hi = durationMs;
    lo = Math.max(0, hi - span);
  }
  const pct = (ms: number) => `${Math.min(100, Math.max(0, ((ms - lo) / (hi - lo)) * 100))}%`;
  const valid = inMs != null && outMs != null && outMs > inMs;
  return (
    <div className="space-y-3 rounded-md border bg-muted/30 p-3">
      <div
        className="relative h-10 cursor-pointer rounded-md bg-muted"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          onSeek(Math.round(lo + ((e.clientX - r.left) / r.width) * (hi - lo)));
        }}
      >
        {valid && (
          <div
            className="absolute inset-y-0 rounded-md bg-primary/30 ring-1 ring-primary"
            style={{ left: pct(inMs!), width: `calc(${pct(outMs!)} - ${pct(inMs!)})` }}
          />
        )}
        <div className="absolute inset-y-0 w-0.5 bg-accent" style={{ left: pct(currentMs) }} />
        <span className="absolute bottom-0.5 left-1 text-[10px] tabular-nums text-muted-foreground">
          {formatVideoTime(lo)}
        </span>
        <span className="absolute bottom-0.5 right-1 text-[10px] tabular-nums text-muted-foreground">
          {formatVideoTime(hi)}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1">
        {[-5000, -1000, -200].map((d) => (
          <Button key={d} size="sm" variant="outline" className="h-8 px-2" onClick={() => onStep(d)}>
            {d / 1000}s
          </Button>
        ))}
        <span className="px-2 text-sm font-semibold tabular-nums">{formatVideoTime(currentMs)}</span>
        {[200, 1000, 5000].map((d) => (
          <Button key={d} size="sm" variant="outline" className="h-8 px-2" onClick={() => onStep(d)}>
            +{d / 1000}s
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onSetIn}>
          Set start here
          <span className="ml-2 tabular-nums text-muted-foreground">
            {inMs != null ? formatVideoTime(inMs) : "—"}
          </span>
        </Button>
        <Button variant="outline" onClick={onSetOut}>
          Set end here
          <span className="ml-2 tabular-nums text-muted-foreground">
            {outMs != null ? formatVideoTime(outMs) : "—"}
          </span>
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={!valid || saving} onClick={() => void onSave()}>
          Save
        </Button>
        <Button size="sm" variant="outline" disabled={!valid} onClick={onPlaySelection}>
          <Play className="mr-1 h-4 w-4" /> Play selection
        </Button>
        {hasSaved && onReset && (
          <Button size="sm" variant="ghost" disabled={saving} onClick={() => void onReset()}>
            <RotateCcw className="mr-1 h-4 w-4" /> Reset to tagged timing
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Move the video to the frame you want, then press Set start / Set end. Saved for this
        playlist only — the tagged event timing is not changed.
      </p>
    </div>
  );
}
