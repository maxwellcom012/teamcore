// Tactical meeting mode: one slide at a time, full screen, arrow keys or the
// on-screen buttons to move. Each slide replays a moment that was already
// tagged and redraws the saved annotation over it — nothing is recalculated.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TelestrationCanvas } from "./telestration-canvas";
import { shapesSchema, type Shape } from "@/lib/telestration/shapes";
import { requestVideoPlayback, seekVideo } from "@/lib/matches/video-playback";
import {
  DEFAULT_CLIP_ROLL,
  clipStatusMessage,
  resolveClip,
  type ResolvedClip,
} from "@/lib/matches/video-clip";
import { getSessionVideoUrl } from "@/components/matches/tagging/video/video-session-urls";
import type { VideoSourceRow } from "@/lib/matches/video-sync";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

export interface DeckSlideView {
  id: string;
  title: string | null;
  note: string | null;
  freeze_ms: number;
  event: OverlayEvent | null;
  shapes: Shape[];
  matchLabel: string;
}

export function buildSlideViews(
  slides: { id: string; title: string | null; note: string | null; freeze_ms: number; match_id: string | null; event_id: string | null; annotation_id: string | null }[],
  events: OverlayEvent[],
  annotations: { id: string; shapes: unknown; note: string | null }[],
  matches: { id: string; opponent_name: string | null; kickoff_at: string | null }[],
): DeckSlideView[] {
  const eventMap = new Map(events.map((e) => [e.id, e]));
  const annotationMap = new Map(annotations.map((a) => [a.id, a]));
  const matchMap = new Map(matches.map((m) => [m.id, m]));
  return slides.map((slide) => {
    const annotation = slide.annotation_id ? annotationMap.get(slide.annotation_id) : undefined;
    const parsed = annotation ? shapesSchema.safeParse(annotation.shapes) : null;
    const match = slide.match_id ? matchMap.get(slide.match_id) : undefined;
    return {
      id: slide.id,
      title: slide.title,
      note: slide.note ?? annotation?.note ?? null,
      freeze_ms: slide.freeze_ms,
      event: slide.event_id ? (eventMap.get(slide.event_id) ?? null) : null,
      shapes: parsed?.success ? parsed.data : [],
      matchLabel: match?.opponent_name ? `vs ${match.opponent_name}` : "Match",
    };
  });
}

export function DeckPresenter({
  title,
  slides,
  sources,
}: {
  title: string;
  slides: DeckSlideView[];
  sources: VideoSourceRow[];
}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [currentMs, setCurrentMs] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const slide = slides[index];

  const clip: ResolvedClip | null = useMemo(() => {
    if (!slide?.event) return null;
    return resolveClip({
      event: slide.event,
      sources,
      sessionUrl: (source) => getSessionVideoUrl(source.match_id, source.period),
      roll: DEFAULT_CLIP_ROLL,
    });
  }, [slide, sources]);

  const start = useCallback(async () => {
    const el = videoRef.current;
    if (!el || !clip || clip.status !== "ready") return;
    setMessage(null);
    seekVideo(el, clip.playStartMs);
    const failure = await requestVideoPlayback(el);
    if (failure) setMessage(failure.message);
  }, [clip]);

  useEffect(() => {
    setMessage(null);
    const el = videoRef.current;
    if (el && clip?.status === "ready" && el.readyState >= 1) seekVideo(el, clip.playStartMs);
  }, [clip]);

  const go = useCallback(
    (delta: number) => {
      setIndex((i) => Math.min(Math.max(0, i + delta), Math.max(0, slides.length - 1)));
    },
    [slides.length],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "PageDown") go(1);
      if (e.key === "ArrowLeft" || e.key === "PageUp") go(-1);
      if (e.key === " ") {
        e.preventDefault();
        const el = videoRef.current;
        if (!el) return;
        if (el.paused) void start();
        else el.pause();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, start]);

  if (!slide) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 text-center">
        <p className="text-sm font-medium">This meeting has no moments yet</p>
        <p className="text-xs text-muted-foreground">
          Add moments from a match clip to present them here.
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-black text-white">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="truncate text-xs text-white/60">
            {slide.matchLabel}
            {slide.event ? ` · ${String(slide.event.minute ?? 0).padStart(2, "0")}:${String(slide.event.second ?? 0).padStart(2, "0")}` : ""}
          </p>
        </div>
        <p className="text-xs tabular-nums text-white/60">
          {index + 1} / {slides.length}
        </p>
      </div>

      <div className="relative flex flex-1 items-center justify-center px-2">
        {clip && clip.status === "ready" && clip.url ? (
          <div className="relative w-full max-w-6xl">
            <video
              key={clip.url}
              ref={videoRef}
              src={clip.url}
              className="w-full rounded-lg bg-black"
              playsInline
              preload="metadata"
              // No crossOrigin: club video hosts send no CORS headers, and
              // asking for it makes the browser refuse to load the file.
              onLoadedMetadata={() => {
                const el = videoRef.current;
                if (el) seekVideo(el, clip.playStartMs);
              }}
              onTimeUpdate={() => {
                const el = videoRef.current;
                if (!el) return;
                setCurrentMs(Math.round(el.currentTime * 1000));
                if (clip.playEndMs > 0 && el.currentTime * 1000 >= clip.playEndMs) el.pause();
              }}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onError={() => setMessage("This video could not be loaded — check the file or the URL")}
            />
            <TelestrationCanvas
              shapes={slide.shapes}
              onChange={() => {}}
              tool="select"
              color="#facc15"
              width={5}
              readOnly
              timeMs={currentMs}
            />
          </div>
        ) : (
          <div className="max-w-md rounded-lg border border-dashed border-white/20 p-8 text-center">
            <VideoOff className="mx-auto mb-2 h-6 w-6 text-white/60" />
            <p className="text-sm font-medium">Video unavailable for this moment</p>
            <p className="mt-1 text-xs text-white/60">
              {clip ? clipStatusMessage(clip.status) : "This slide has no tagged moment attached."}
            </p>
          </div>
        )}
      </div>

      {(slide.title || slide.note) && (
        <div className="px-6 pb-2 text-center">
          {slide.title && <p className="text-base font-semibold">{slide.title}</p>}
          {slide.note && <p className="text-sm text-white/70">{slide.note}</p>}
        </div>
      )}
      {message && <p className="px-6 pb-1 text-center text-xs text-amber-300">{message}</p>}

      <div className="flex items-center justify-center gap-2 pb-5">
        <Button variant="secondary" size="sm" onClick={() => go(-1)} disabled={index === 0}>
          <ChevronLeft className="mr-1 h-4 w-4" /> Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            const el = videoRef.current;
            if (!el) return;
            if (el.paused) void start();
            else el.pause();
          }}
        >
          {playing ? <Pause className="mr-1 h-4 w-4" /> : <Play className="mr-1 h-4 w-4" />}
          {playing ? "Pause" : "Play"}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => void start()}>
          <RotateCcw className="mr-1 h-4 w-4" /> Replay
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => go(1)}
          disabled={index >= slides.length - 1}
        >
          Next <ChevronRight className="ml-1 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
