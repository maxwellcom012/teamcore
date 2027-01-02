import { attempt, fail, ok, StudioError, type Result } from "../../core/errors";
import type {
  CapturedFrame,
  FrameRequest,
  LocalMediaFile,
  VideoClipInfo,
  VideoEngine,
} from "../../core/contracts";
import type { Logger } from "../../core/logger";
import {
  createVideoStore,
  frameClockOf,
  INITIAL_VIDEO_STATE,
  type VideoStore,
  type ViewZoom,
} from "../../core/video/video-store";
import { scopeWindow } from "../../core/video/periods";
import {
  clampFrame,
  clampTime,
  frameAt,
  snapFrameRate,
  timeOfFrame,
} from "../../core/video/timecode";

/** The subset of HTMLVideoElement the engine relies on (lets tests use a fake). */
export interface MediaElement extends EventTarget {
  currentTime: number;
  readonly duration: number;
  readonly videoWidth: number;
  readonly videoHeight: number;
  readonly paused: boolean;
  readonly readyState: number;
  playbackRate: number;
  volume?: number;
  muted?: boolean;
  preload: string;
  crossOrigin?: string | null;
  src: string;
  readonly buffered?: TimeRanges;
  getVideoPlaybackQuality?(): VideoPlaybackQuality;
  load(): void;
  play(): Promise<void>;
  pause(): void;
  removeAttribute(name: string): void;
  fastSeek?(time: number): void;
  requestVideoFrameCallback?(cb: (now: number, meta: VideoFrameCallbackMetadata) => void): number;
  cancelVideoFrameCallback?(handle: number): void;
}

export const PLAYBACK_RATES = [0.25, 0.5, 1, 1.5, 2] as const;
const OPEN_TIMEOUT_MS = 30_000;
const SEEK_TIMEOUT_MS = 8_000;
const MAX_ZOOM = 8;

/**
 * Video engine over one streaming media element.
 * - Files are streamed from disk (Tauri asset protocol / blob URL), never read into memory.
 * - Seeks are coalesced: only the latest target is decoded, so scrubbing never queues up.
 * - Frame positions use mid-frame targets and compositor media time for exact frame numbers.
 */
export function createElementVideoEngine(
  video: MediaElement,
  logger: Logger,
  options: { store?: VideoStore; frameRate?: number } = {},
): VideoEngine {
  const log = logger.child("video");
  const store = options.store ?? createVideoStore();
  let canvas: HTMLCanvasElement | null = null;
  let sourceEpoch = 0;
  let swapping = false;
  let presented: number | null = null;
  let decodeTotal = 0; let decodeCount = 0;

  // ---- seek pump -------------------------------------------------------
  let inflight = false;
  let queued: { time: number; fast: boolean } | null = null;
  let waiters: Array<(settled: boolean) => void> = [];
  let seekTimer: ReturnType<typeof setTimeout> | null = null;

  const settle = (settled: boolean) => {
    if (seekTimer) clearTimeout(seekTimer);
    seekTimer = null;
    inflight = false;
    store.set({ seeking: false, currentTime: video.currentTime });
    const pending = waiters;
    waiters = [];
    for (const resolve of pending) resolve(settled);
  };

  const issue = (time: number, fast: boolean) => {
    inflight = true;
    store.set({ seeking: true });
    if (seekTimer) clearTimeout(seekTimer);
    seekTimer = setTimeout(() => settle(false), SEEK_TIMEOUT_MS);
    if (fast && typeof video.fastSeek === "function") video.fastSeek(time);
    else video.currentTime = time;
  };

  const onSeeked = () => {
    if (queued) {
      const next = queued;
      queued = null;
      issue(next.time, next.fast);
      return;
    }
    settle(true);
  };

  const requestSeek = (time: number, fast: boolean): Promise<boolean> => {
    const target = clampTime(time, store.get().durationSeconds);
    // Optimistic position so the timeline follows the pointer immediately.
    store.set({ currentTime: target });
    const done = new Promise<boolean>((resolve) => waiters.push(resolve));
    if (inflight) queued = { time: target, fast };
    else issue(target, fast);
    return done;
  };

  // ---- presented-frame clock ------------------------------------------
  let frameHandle: number | null = null;
  let rafHandle: number | null = null;
  let lastMeta: { presented: number; media: number } | null = null;
  const intervals: number[] = [];

  const measure = (meta: VideoFrameCallbackMetadata) => {
    if (store.get().playbackFile || store.get().frameRateSource !== "assumed" || video.playbackRate !== 1 || video.paused) {
      lastMeta = null;
      return;
    }
    if (lastMeta && meta.presentedFrames - lastMeta.presented === 1) {
      const dt = meta.mediaTime - lastMeta.media;
      if (dt > 0 && dt < 0.2) intervals.push(dt);
    }
    lastMeta = { presented: meta.presentedFrames, media: meta.mediaTime };
    if (intervals.length >= 24) {
      const sorted = [...intervals].sort((a, b) => a - b);
      const snapped = snapFrameRate(1 / sorted[Math.floor(sorted.length / 2)]!);
      intervals.length = 0;
      if (snapped) {
        store.set({ frameRate: snapped, frameRateSource: "measured" });
        log.info("Measured frame rate", { fps: snapped });
      }
    }
  };

  const onVideoFrame = (_now: number, meta: VideoFrameCallbackMetadata) => {
    if (!swapping && !store.get().seeking && (!video.paused || Math.abs(meta.mediaTime - video.currentTime) <= 1 / store.get().frameRate)) store.set({ currentTime: meta.mediaTime });
    // Readers of the paused picture (cleaned frame, player cut-out) repaint from this, never from the seek alone.
    if (video.paused) store.set({ pictureRevision: store.get().pictureRevision + 1 });
    presented = meta.presentedFrames;
    if (typeof meta.processingDuration === 'number' && Number.isFinite(meta.processingDuration)) { decodeTotal += meta.processingDuration * 1000; decodeCount++; }
    measure(meta);
    frameHandle = video.requestVideoFrameCallback?.(onVideoFrame) ?? null;
  };

  const rafLoop = () => {
    if (!store.get().seeking) store.set({ currentTime: video.currentTime });
    rafHandle = !video.paused && typeof requestAnimationFrame === "function" ? requestAnimationFrame(rafLoop) : null;
  };

  const startClock = () => {
    if (typeof video.requestVideoFrameCallback === "function") {
      if (frameHandle == null) frameHandle = video.requestVideoFrameCallback(onVideoFrame);
    } else if (rafHandle == null && typeof requestAnimationFrame === "function") {
      rafHandle = requestAnimationFrame(rafLoop);
    }
  };

  const stopClock = () => {
    if (frameHandle != null) video.cancelVideoFrameCallback?.(frameHandle);
    if (rafHandle != null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafHandle);
    frameHandle = null;
    rafHandle = null;
  };

  // ---- freeze ----------------------------------------------------------
  let freezeTimer: ReturnType<typeof setTimeout> | null = null;
  let resumeAfterFreeze = false;
  const clearFreeze = () => {
    if (freezeTimer) clearTimeout(freezeTimer);
    freezeTimer = null;
    store.set({ frozen: false, freezeEndsAt: null });
  };

  // ---- scrubbing -------------------------------------------------------
  let resumeAfterScrub = false;
  let scrubTarget: number | null = null;

  // ---- element events --------------------------------------------------
  video.addEventListener("seeked", onSeeked);
  video.addEventListener("play", () => {
    store.set({ playing: true });
    startClock();
  });
  video.addEventListener("pause", () => {
    store.set({ playing: false, currentTime: video.currentTime });
  });
  video.addEventListener("ratechange", () => store.set({ rate: video.playbackRate }));
  video.addEventListener("timeupdate", () => {
    if (!store.get().seeking && frameHandle == null) store.set({ currentTime: video.currentTime });
  });
  video.addEventListener("progress", () => {
    const ranges = video.buffered;
    if (ranges && ranges.length > 0) store.set({ bufferedEnd: ranges.end(ranges.length - 1) });
  });
  video.addEventListener("error", () => {
    if (store.get().status === "empty" || swapping) return;
    if (store.get().playbackFile) { void engine.switchSource(null); return; }
    store.set({ status: "error", error: "This video could not be played. Check that the file is a supported MP4." });
    if (inflight) settle(false);
  });

  const waitForMetadata = () =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("Timed out reading video metadata"));
      }, OPEN_TIMEOUT_MS);
      const onMeta = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error("Video metadata failed to load"));
      };
      const cleanup = () => {
        clearTimeout(timer);
        video.removeEventListener("loadedmetadata", onMeta);
        video.removeEventListener("error", onError);
      };
      video.addEventListener("loadedmetadata", onMeta);
      video.addEventListener("error", onError);
    });

  const engine: VideoEngine = {
    id: "element-video-engine",
    store,

    open(file: LocalMediaFile) {
      engine.close();
      store.set({ status: "loading", file, error: null });
      return attempt("video", "This video could not be opened. Check that it is a supported MP4 file.", async () => {
        // Metadata only: the element streams the rest with range requests.
        video.preload = "metadata";
        // Local asset URLs are another origin for the webview: without this the frame cannot be read for export or keying.
        video.crossOrigin = "anonymous";
        video.src = file.sourceUrl;
        const loaded = waitForMetadata();
        video.load();
        await loaded;
        const fps = options.frameRate ?? INITIAL_VIDEO_STATE.frameRate;
        const info: VideoClipInfo = {
          durationSeconds: video.duration,
          width: video.videoWidth,
          height: video.videoHeight,
          frameRate: fps,
        };
        store.set({
          status: "ready",
          durationSeconds: video.duration,
          width: video.videoWidth,
          height: video.videoHeight,
          frameRate: fps,
          frameRateSource: options.frameRate ? "manual" : "assumed",
          currentTime: 0,
          rate: 1,
        });
        video.playbackRate = 1;
        startClock();
        log.info("Opened clip", { name: file.name, sizeBytes: file.sizeBytes, ...info });
        return info;
      }).then((result) => {
        if (!result.ok) store.set({ status: "error", error: result.error.userMessage });
        return result;
      });
    },

    async switchSource(preview) {
      // Snapshot the actual element position; a paused compositor callback can lag behind a completed seek.
      const saved = { ...store.get(), currentTime: video.currentTime };
      if (!saved.file || saved.status !== "ready" || swapping || saved.scrubbing || saved.seeking || saved.frozen) return fail(new StudioError("video", "Source switch unavailable", "Finish seeking or the freeze before switching preview sources."));
      const epoch = sourceEpoch;
      swapping = true;
      stopClock(); video.pause();
      store.set({ switchingSource: true });
      const load = async (source: LocalMediaFile) => {
        presented = null; decodeTotal = 0; decodeCount = 0;
        video.src = source.sourceUrl;
        const loaded = waitForMetadata(); video.load(); await loaded;
        if (epoch !== sourceEpoch) throw new Error("Source selection changed");
        if (Math.abs(video.duration - saved.durationSeconds) > Math.max(0.1, 2 / saved.frameRate)) throw new Error("Preview duration does not match the original");
        video.playbackRate = saved.rate;
        if (!(await requestSeek(saved.currentTime, false))) throw new Error("Preview position could not be restored");
        if (Math.abs(video.currentTime - saved.currentTime) > 0.5 / saved.frameRate) throw new Error("Preview cannot seek accurately to the original position");
      };
      const result = await attempt("video", "Proxy preview failed. Original media is restored when available.", async () => {
        await load(preview ?? saved.file!);
        store.set({ playbackFile: preview, error: null });
      });
      if (!result.ok && epoch === sourceEpoch) {
        try { await load(saved.file); store.set({ playbackFile: null, status: "ready", error: result.error.userMessage }); }
        catch { store.set({ playbackFile: null, status: "error", error: "Original media could not be restored. Relink it in the media library." }); }
      }
      swapping = false;
      if (epoch === sourceEpoch) {
        store.set({ switchingSource: false }); startClock();
        if (saved.playing && store.get().status === "ready") await video.play().catch(() => undefined);
      }
      return result;
    },

    close() {
      sourceEpoch++;
      stopClock();
      clearFreeze();
      queued = null;
      if (inflight) settle(false);
      video.pause();
      if (store.get().status !== "empty") {
        video.removeAttribute("src");
        video.load();
      }
      intervals.length = 0;
      presented = null; decodeTotal = 0; decodeCount = 0;
      lastMeta = null;
      store.set({ ...INITIAL_VIDEO_STATE });
    },

    play() {
      if (swapping) return Promise.resolve(fail(new StudioError("video", "Source is switching", "Wait for the preview source to finish switching.")));
      clearFreeze();
      resumeAfterFreeze = false;
      return attempt("video", "Playback could not start.", async () => {
        const { end } = scopeWindow(store.get().scope, store.get().periodMarks, store.get().durationSeconds);
        if (video.currentTime >= end - 0.01) await requestSeek(scopeWindow(store.get().scope, store.get().periodMarks, store.get().durationSeconds).start, false);
        await video.play();
      });
    },

    pause() {
      clearFreeze();
      video.pause();
    },

    togglePlay() {
      if (video.paused || store.get().frozen) return engine.play();
      engine.pause();
      return Promise.resolve(ok(undefined));
    },

    async seek(timeSeconds) {
      if (swapping) return fail(new StudioError("video", "Source is switching", "Wait for the preview source to finish switching."));
      const settled = await requestSeek(timeSeconds, false);
      return settled
        ? ok(undefined)
        : fail(new StudioError("video", "Seek did not settle", "The video could not move to that moment."));
    },

    scrub(timeSeconds) {
      if (swapping) return;
      if (!store.get().scrubbing) {
        resumeAfterScrub = !video.paused;
        clearFreeze();
        video.pause();
        store.set({ scrubbing: true });
      }
      scrubTarget = timeSeconds;
      void requestSeek(timeSeconds, true);
    },

    async endScrub() {
      if (!store.get().scrubbing) return ok(undefined);
      store.set({ scrubbing: false });
      const target = scrubTarget ?? video.currentTime;
      scrubTarget = null;
      const result = await engine.seek(target);
      if (result.ok && resumeAfterScrub) await video.play().catch(() => undefined);
      resumeAfterScrub = false;
      return result;
    },

    async seekFrame(frame) {
      const { durationSeconds, frameRate } = store.get();
      const target = clampFrame(frame, durationSeconds, frameRate);
      const result = await engine.seek(timeOfFrame(target, frameRate));
      if (!result.ok) return fail(result.error);
      // The element may report a time a hair off; the frame we asked for is authoritative.
      store.set({ currentTime: timeOfFrame(target, frameRate) });
      return ok(target);
    },

    stepFrames(count) {
      engine.pause();
      const { currentTime, frameRate } = store.get();
      return engine.seekFrame(frameAt(currentTime, frameRate) + count);
    },

    stepSeconds(seconds) {
      return engine.seek(store.get().currentTime + seconds);
    },

    setRate(rate) {
      const safe = Math.min(4, Math.max(0.1, rate));
      video.playbackRate = safe;
      store.set({ rate: safe });
    },

    setVolume(volume) {
      const safe = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
      video.volume = safe;
      if (safe > 0) video.muted = false;
      store.set({ volume: safe, muted: safe === 0 ? store.get().muted : false });
    },

    setMuted(muted) {
      video.muted = muted;
      store.set({ muted });
    },

    setFrameRate(fps, source) {
      if (!Number.isFinite(fps) || fps <= 0) return;
      intervals.length = 0;
      store.set({ frameRate: fps, frameRateSource: source });
    },

    freeze(ms) {
      if (swapping || store.get().status !== "ready") return;
      // Pause synchronously: the frame on screen is held this instant.
      resumeAfterFreeze = !video.paused || (store.get().frozen && resumeAfterFreeze);
      if (freezeTimer) clearTimeout(freezeTimer);
      video.pause();
      store.set({ frozen: true, freezeEndsAt: Date.now() + ms });
      freezeTimer = setTimeout(() => {
        freezeTimer = null;
        store.set({ frozen: false, freezeEndsAt: null });
        if (resumeAfterFreeze) void video.play().catch(() => undefined);
        resumeAfterFreeze = false;
      }, ms);
    },

    unfreeze() {
      const resume = resumeAfterFreeze;
      resumeAfterFreeze = false;
      clearFreeze();
      if (resume) void video.play().catch(() => undefined);
    },

    setZoom(zoom: ViewZoom) {
      const scale = Math.min(MAX_ZOOM, Math.max(1, zoom.scale));
      const limit = (1 - 1 / scale) / 2;
      const clampPan = (v: number) => Math.min(limit, Math.max(-limit, v));
      store.set({ zoom: { scale, x: clampPan(zoom.x), y: clampPan(zoom.y) } });
    },

    setPeriodMark(period, timeSeconds) {
      const marks = { ...store.get().periodMarks };
      if (timeSeconds == null) delete marks[period];
      else marks[period] = clampTime(timeSeconds, store.get().durationSeconds);
      store.set({ periodMarks: marks, scope: timeSeconds == null && store.get().scope === period ? "full" : store.get().scope });
    },

    async selectScope(scope) {
      store.set({ scope });
      const state = store.get();
      const window = scopeWindow(scope, state.periodMarks, state.durationSeconds);
      if (state.currentTime < window.start || state.currentTime >= window.end) {
        return engine.seek(window.start);
      }
      return ok(undefined);
    },

    currentTime() {
      return store.get().currentTime;
    },

    frameClock() {
      return frameClockOf(store.get());
    },

    async captureFrame(request: FrameRequest = {}): Promise<Result<CapturedFrame>> {
      if (!video.videoWidth || !video.videoHeight) {
        return fail(new StudioError("video", "No video dimensions", "Open a video before capturing a frame."));
      }
      if (request.timeSeconds !== undefined) {
        const { frameRate } = store.get();
        if (frameAt(request.timeSeconds, frameRate) !== store.get().frame) {
          const seeked = await engine.seek(request.timeSeconds);
          if (!seeked.ok) return fail(seeked.error);
        }
      }
      const scale = request.maxWidth ? Math.min(1, request.maxWidth / video.videoWidth) : 1;
      const width = Math.max(1, Math.round(video.videoWidth * scale));
      const height = Math.max(1, Math.round(video.videoHeight * scale));
      canvas ??= document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return fail(new StudioError("video", "No 2D context", "The frame could not be read."));
      ctx.drawImage(video as unknown as CanvasImageSource, 0, 0, width, height);
      const data = ctx.getImageData(0, 0, width, height);
      const state = store.get();
      return ok({ timeSeconds: state.currentTime, frame: state.frame, width, height, pixels: data.data });
    },

    playbackMetrics() {
      let quality: VideoPlaybackQuality | null = null;
      try { quality = video.getVideoPlaybackQuality?.() ?? null; } catch { /* Unavailable is not zero. */ }
      const average = decodeCount > 0 ? decodeTotal / decodeCount : null;
      decodeTotal = 0; decodeCount = 0;
      return { presented, total: quality?.totalVideoFrames ?? null, dropped: quality?.droppedVideoFrames ?? null, decodeMs: average, width: video.videoWidth, height: video.videoHeight };
    },
    frameSource() {
      return store.get().status === "ready" ? (video as unknown as CanvasImageSource) : null;
    },
  };

  return engine;
}
