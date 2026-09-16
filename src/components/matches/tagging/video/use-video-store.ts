// Phase 3 — video source + playback state for the Tagging Workspace.
//
// One video per half. The database row records WHAT the source is (local file
// name or http(s) URL) and how its 00:00 maps onto the match clock; the actual
// media element lives in the widget. Local files cannot be persisted by the
// browser, so their object URL is kept in a module-scoped session map and the
// analyst re-attaches the file after a reload (the row itself survives, so the
// widget knows exactly which file to ask for).
//
// Timestamps are ALWAYS read from the real HTMLVideoElement.currentTime — never
// from elapsed UI time — and are snapshotted when a tag starts so time spent
// filling the form can never advance the stored value.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { MatchPeriod } from "@/lib/matches/clock";
import {
  clockMsToVideoMs,
  defaultClockOffsetMs,
  isVideoPeriod,
  videoMsToClockMs,
  type VideoSourceRow,
  type VideoStamp,
} from "@/lib/matches/video-sync";
import { probeVideoUrl } from "@/lib/matches/video-probe";
import { requestVideoPlayback } from "@/lib/matches/video-playback";
import {
  deleteVideoSource,
  listVideoSources,
  updateVideoSourceMeta,
  upsertVideoSource,
} from "@/lib/match-video.functions";

// Session-scoped object URLs for local files (shared with the clip player).
import {
  sessionVideoUrls as objectUrls,
  sessionUrlKey as urlKey,
} from "./video-session-urls";


export interface VideoPlaybackState {
  loading: boolean;
  ready: boolean;
  error: string | null;
  playing: boolean;
  currentMs: number;
  durationMs: number | null;
  volume: number;
  muted: boolean;
}

const INITIAL_PLAYBACK: VideoPlaybackState = {
  loading: false,
  ready: false,
  error: null,
  playing: false,
  currentMs: 0,
  durationMs: null,
  volume: 1,
  muted: false,
};

export interface VideoStoreApi {
  period: MatchPeriod;
  /** Whether the period on the clock owns a video file at all. */
  supported: boolean;
  source: VideoSourceRow | null;
  sources: VideoSourceRow[];
  playbackUrl: string | null;
  /** Row exists but the local file must be re-picked in this session. */
  needsReattach: boolean;
  playback: VideoPlaybackState;
  videoRef: React.MutableRefObject<HTMLVideoElement | null>;
  busy: boolean;
  attachFile: (file: File) => Promise<void>;
  attachUrl: (url: string) => Promise<void>;
  reattachFile: (file: File) => void;
  removeSource: () => Promise<void>;
  setClockOffsetMs: (ms: number) => Promise<void>;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  seekToVideoMs: (ms: number) => void;
  seekToClockMs: (ms: number) => void;
  /** Relative seek (used by the -5s/+5s buttons and the arrow keys). */
  seekBy: (deltaMs: number) => void;
  /** Live read straight off the media element — never stale React state. */
  readCurrentMs: () => number | null;
  /** Current playback speed (1 = normal). */
  rate: number;
  setRate: (r: number) => void;
  setVolume: (v: number) => void;
  toggleMuted: () => void;
  toggleFullscreen: () => void;
  /** Bind the media element handlers. */
  bind: {
    onLoadedMetadata: () => void;
    onTimeUpdate: () => void;
    onPlay: () => void;
    onPause: () => void;
    onWaiting: () => void;
    onError: () => void;
    onVolumeChange: () => void;
    onSeeking: () => void;
    onSeeked: () => void;
    onEnded: () => void;
  };
  /** Snapshot of the real media clock; null when no video is loaded. */
  captureStamp: () => VideoStamp | null;
  clockOffsetMs: number;
  toClockMs: (videoMs: number) => number;
  toVideoMs: (clockMs: number) => number;
}

interface UpsertSourceInput {
  match_id: string;
  period: "first_half" | "second_half" | "extra_time_first" | "extra_time_second";
  kind: "local_file" | "url" | "server";
  source_url: string | null;
  file_name: string | null;
  file_size: number | null;
  mime_type: string | null;
  duration_ms: number | null;
  clock_offset_ms: number;
  label: string | null;
}

const POS_PREFIX = "SHABANA_FC_VIDEO_POS_";

function posKey(matchId: string, period: string) {
  return `${POS_PREFIX}${matchId}_${period}`;
}

function readSavedPosition(matchId: string, period: string): number | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(posKey(matchId, period));
  const n = raw == null ? NaN : Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function writeSavedPosition(matchId: string, period: string, ms: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(posKey(matchId, period), String(Math.max(0, Math.round(ms))));
  } catch {
    /* storage unavailable */
  }
}

export function useVideoStore(matchId: string, period: MatchPeriod): VideoStoreApi {
  const qc = useQueryClient();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playback, setPlayback] = useState<VideoPlaybackState>(INITIAL_PLAYBACK);
  const [localUrl, setLocalUrl] = useState<string | null>(
    () => objectUrls.get(urlKey(matchId, period))?.url ?? null,
  );

  const queryKey = useMemo(() => ["match-video-sources", matchId] as const, [matchId]);
  const sourcesQ = useQuery({
    queryKey,
    queryFn: () => listVideoSources({ data: { matchId } }),
  });
  const sources = (sourcesQ.data ?? []) as unknown as VideoSourceRow[];
  const supported = isVideoPeriod(period);
  const source = useMemo(() => sources.find((s) => s.period === period) ?? null, [sources, period]);

  // Keep the in-memory object URL in sync with the period on the clock.
  useEffect(() => {
    setLocalUrl(objectUrls.get(urlKey(matchId, period))?.url ?? null);
    setPlayback(INITIAL_PLAYBACK);
  }, [matchId, period]);

  const playbackUrl = useMemo(() => {
    if (!source) return null;
    if (source.kind === "url" || source.kind === "server") return source.source_url;
    return localUrl;
  }, [source, localUrl]);

  const needsReattach = !!source && source.kind === "local_file" && !localUrl;
  const clockOffsetMs = source?.clock_offset_ms ?? defaultClockOffsetMs(period);

  const upsertM = useMutation({
    mutationFn: (input: UpsertSourceInput) => upsertVideoSource({ data: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey }),
    onError: (e: Error) => toast.error(e.message ?? "Could not save the video source"),
  });
  const metaM = useMutation({
    mutationFn: (input: { id: string; duration_ms?: number | null; clock_offset_ms?: number }) =>
      updateVideoSourceMeta({ data: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  });
  const deleteM = useMutation({
    mutationFn: (id: string) => deleteVideoSource({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey }),
    onError: (e: Error) => toast.error(e.message ?? "Could not remove the video source"),
  });

  const setSessionUrl = useCallback(
    (file: File) => {
      const key = urlKey(matchId, period);
      const prev = objectUrls.get(key);
      if (prev) URL.revokeObjectURL(prev.url);
      const url = URL.createObjectURL(file);
      objectUrls.set(key, { url, fileName: file.name });
      setLocalUrl(url);
      setPlayback({ ...INITIAL_PLAYBACK, loading: true });
    },
    [matchId, period],
  );

  const attachFile = useCallback(
    async (file: File) => {
      if (!supported) {
        toast.error("Videos are attached per half — switch the clock to a half first");
        return;
      }
      setSessionUrl(file);
      await upsertM.mutateAsync({
        match_id: matchId,
        period: period as "first_half",
        kind: "local_file",
        file_name: file.name,
        file_size: file.size,
        mime_type: file.type || null,
        clock_offset_ms: source?.clock_offset_ms ?? defaultClockOffsetMs(period),
        source_url: null,
        duration_ms: null,
        label: null,
      });
    },
    [matchId, period, supported, setSessionUrl, upsertM, source],
  );

  const attachUrl = useCallback(
    async (url: string) => {
      if (!supported) {
        toast.error("Videos are attached per half — switch the clock to a half first");
        return;
      }
      const probe = await probeVideoUrl(url);
      if (!probe.ok) {
        toast.error(probe.reason ?? "This video URL could not be loaded");
        return;
      }
      const key = urlKey(matchId, period);
      const prev = objectUrls.get(key);
      if (prev) URL.revokeObjectURL(prev.url);
      objectUrls.delete(key);
      setLocalUrl(null);
      setPlayback({ ...INITIAL_PLAYBACK, loading: true });
      await upsertM.mutateAsync({
        match_id: matchId,
        period: period as "first_half",
        kind: "url",
        source_url: probe.url,
        file_name: null,
        file_size: null,
        mime_type: null,
        duration_ms: probe.durationMs,
        clock_offset_ms: source?.clock_offset_ms ?? defaultClockOffsetMs(period),
        label: null,
      });
      if (probe.warning) toast.warning(probe.warning);
    },
    [matchId, period, supported, upsertM, source],
  );

  const reattachFile = useCallback(
    (file: File) => {
      setSessionUrl(file);
      if (source && source.file_name && source.file_name !== file.name) {
        toast.message(`Attached ${file.name} (recorded file: ${source.file_name})`);
      }
    },
    [setSessionUrl, source],
  );

  const removeSource = useCallback(async () => {
    const key = urlKey(matchId, period);
    const prev = objectUrls.get(key);
    if (prev) URL.revokeObjectURL(prev.url);
    objectUrls.delete(key);
    setLocalUrl(null);
    setPlayback(INITIAL_PLAYBACK);
    if (source) await deleteM.mutateAsync(source.id);
  }, [matchId, period, source, deleteM]);

  const setClockOffsetMs = useCallback(
    async (ms: number) => {
      if (!source) return;
      await metaM.mutateAsync({ id: source.id, clock_offset_ms: Math.max(0, Math.round(ms)) });
    },
    [source, metaM],
  );

  // --- playback controls (all act on the real media element) ---
  const play = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    setPlayback((p) => ({ ...p, error: null }));
    void requestVideoPlayback(el).then((failure) => {
      if (failure) setPlayback((p) => ({ ...p, error: failure.message }));
    });
  }, []);
  const pause = useCallback(() => videoRef.current?.pause(), []);
  const togglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) play();
    else el.pause();
  }, [play]);
  const seekToVideoMs = useCallback((ms: number) => {
    const el = videoRef.current;
    if (!el) return;
    const clamped = Math.max(
      0,
      Number.isFinite(el.duration) ? Math.min(ms, el.duration * 1000) : ms,
    );
    el.currentTime = clamped / 1000;
    setPlayback((p) => ({ ...p, currentMs: clamped }));
  }, []);
  const seekToClockMs = useCallback(
    (clockMs: number) => seekToVideoMs(clockMsToVideoMs(clockMs, clockOffsetMs)),
    [seekToVideoMs, clockOffsetMs],
  );
  const readCurrentMs = useCallback((): number | null => {
    const el = videoRef.current;
    if (!el || !Number.isFinite(el.currentTime)) return null;
    return Math.max(0, Math.round(el.currentTime * 1000));
  }, []);
  const seekBy = useCallback(
    (deltaMs: number) => {
      const cur = readCurrentMs();
      if (cur == null) return;
      seekToVideoMs(cur + deltaMs);
    },
    [readCurrentMs, seekToVideoMs],
  );
  const [rate, setRateState] = useState(1);
  const setRate = useCallback((r: number) => {
    const next = Math.min(4, Math.max(0.25, r));
    const el = videoRef.current;
    if (el) el.playbackRate = next;
    setRateState(next);
  }, []);
  const setVolume = useCallback((v: number) => {
    const el = videoRef.current;
    const vol = Math.min(1, Math.max(0, v));
    if (el) {
      el.volume = vol;
      el.muted = vol === 0;
    }
    setPlayback((p) => ({ ...p, volume: vol, muted: vol === 0 }));
  }, []);
  const toggleMuted = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setPlayback((p) => ({ ...p, muted: el.muted }));
  }, []);
  const toggleFullscreen = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => {});
  }, []);

  const bind = useMemo(
    () => ({
      onLoadedMetadata: () => {
        const el = videoRef.current;
        if (!el) return;
        const durationMs = Number.isFinite(el.duration) ? Math.round(el.duration * 1000) : null;
        setPlayback((p) => ({
          ...p,
          loading: false,
          ready: true,
          error: null,
          durationMs,
          currentMs: Math.round(el.currentTime * 1000),
          volume: el.volume,
          muted: el.muted,
        }));
        if (source && durationMs != null && source.duration_ms !== durationMs) {
          metaM.mutate({ id: source.id, duration_ms: durationMs });
        }
        // Autosaved position: resume exactly where the analyst stopped.
        const saved = readSavedPosition(matchId, period);
        if (saved != null && saved > 250 && (durationMs == null || saved < durationMs - 250)) {
          el.currentTime = saved / 1000;
          setPlayback((p) => ({ ...p, currentMs: saved }));
        }
      },
      onTimeUpdate: () => {
        const el = videoRef.current;
        if (!el) return;
        const ms = Math.round(el.currentTime * 1000);
        setPlayback((p) => ({ ...p, currentMs: ms }));
        writeSavedPosition(matchId, period, ms);
      },
      onSeeking: () => {
        const el = videoRef.current;
        if (!el) return;
        setPlayback((p) => ({ ...p, currentMs: Math.round(el.currentTime * 1000) }));
      },
      onSeeked: () => {
        const el = videoRef.current;
        if (!el) return;
        const ms = Math.round(el.currentTime * 1000);
        setPlayback((p) => ({ ...p, currentMs: ms }));
        writeSavedPosition(matchId, period, ms);
      },
      onEnded: () => {
        const el = videoRef.current;
        setPlayback((p) => ({
          ...p,
          playing: false,
          currentMs: el ? Math.round(el.currentTime * 1000) : p.currentMs,
        }));
      },
      onPlay: () =>
        setPlayback((p) => ({ ...p, playing: true, loading: false, error: null })),
      onPause: () => {
        const el = videoRef.current;
        if (el) writeSavedPosition(matchId, period, Math.round(el.currentTime * 1000));
        setPlayback((p) => ({ ...p, playing: false }));
      },
      onWaiting: () => setPlayback((p) => ({ ...p, loading: true })),
      onError: () =>
        setPlayback((p) => ({
          ...p,
          loading: false,
          ready: false,
          error: "This video could not be loaded — check the file or the URL",
        })),
      onVolumeChange: () => {
        const el = videoRef.current;
        if (!el) return;
        setPlayback((p) => ({ ...p, volume: el.volume, muted: el.muted }));
      },
    }),
    [source, metaM, matchId, period],
  );

  useEffect(() => {
    const flush = () => {
      const el = videoRef.current;
      if (el && Number.isFinite(el.currentTime))
        writeSavedPosition(matchId, period, Math.round(el.currentTime * 1000));
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", flush);
    return () => {
      flush();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", flush);
    };
  }, [matchId, period]);

  const captureStamp = useCallback((): VideoStamp | null => {
    const el = videoRef.current;
    if (!el || !source || !playbackUrl) return null;
    if (!Number.isFinite(el.currentTime)) return null;
    const durationMs = Number.isFinite(el.duration) ? Math.round(el.duration * 1000) : null;
    return {
      sourceId: source.id,
      videoMs: Math.max(0, Math.round(el.currentTime * 1000)),
      durationMs,
    };
  }, [source, playbackUrl]);

  const toClockMs = useCallback(
    (videoMs: number) => videoMsToClockMs(videoMs, clockOffsetMs),
    [clockOffsetMs],
  );
  const toVideoMs = useCallback(
    (clockMs: number) => clockMsToVideoMs(clockMs, clockOffsetMs),
    [clockOffsetMs],
  );

  return {
    period,
    supported,
    source,
    sources,
    playbackUrl,
    needsReattach,
    playback,
    videoRef,
    busy: upsertM.isPending || deleteM.isPending,
    attachFile,
    attachUrl,
    reattachFile,
    removeSource,
    setClockOffsetMs,
    play,
    pause,
    togglePlay,
    seekToVideoMs,
    seekToClockMs,
    seekBy,
    readCurrentMs,
    rate,
    setRate,
    setVolume,
    toggleMuted,
    toggleFullscreen,
    bind,
    captureStamp,
    clockOffsetMs,
    toClockMs,
    toVideoMs,
  };
}
