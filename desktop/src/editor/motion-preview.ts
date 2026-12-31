import { useEffect, useSyncExternalStore } from "react";
import type { VideoEngine } from "../core/contracts";

/**
 * The one clock of a frozen-frame animation preview. While it is set, the
 * editor draws every graphic at this presentation time instead of the video's
 * own moment, so motion can be watched (or stepped through) while the picture
 * stands still. It only supplies a time: what is drawn at that time is decided
 * by the same motion evaluation the export uses.
 */
export interface PreviewState {
  /** Presentation seconds the graphics are drawn at. */
  readonly time: number;
  readonly running: boolean;
  readonly from: number;
  readonly length: number;
}
export interface MotionPreview {
  get(): PreviewState | null;
  subscribe(listener: () => void): () => void;
  /** Plays `length` seconds starting at presentation time `from`; loops until stopped unless `once`. */
  play(from: number, length: number, once?: boolean): void;
  /** Holds the graphics at one moment (keyframe navigation, scrubbing the animation lane). */
  seek(time: number): void;
  stop(): void;
}
export interface PreviewHost {
  now(): number;
  request(callback: () => void): number;
  cancel(handle: number): void;
  /** Highest number of preview pictures per second (from the performance manager). */
  fps?: () => number;
}
const browserHost: PreviewHost = {
  now: () => performance.now(),
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
};

export function createMotionPreview(host: PreviewHost = browserHost): MotionPreview {
  let state: PreviewState | null = null;
  let handle = 0, startedAt = 0, lastEmit = 0, once = false;
  const listeners = new Set<() => void>();
  const emit = (next: PreviewState | null) => { state = next; listeners.forEach((l) => l()); };
  const halt = () => { if (handle) host.cancel(handle); handle = 0; };
  const tick = () => {
    handle = 0;
    if (!state?.running) return;
    const now = host.now();
    const elapsed = (now - startedAt) / 1000;
    if (once && elapsed >= state.length) { emit({ ...state, time: state.from + state.length, running: false }); return; }
    const cap = host.fps?.() ?? 60;
    if (now - lastEmit >= 1000 / Math.max(1, cap) - 1) {
      lastEmit = now;
      emit({ ...state, time: state.from + (elapsed % state.length) });
    }
    handle = host.request(tick);
  };
  return {
    get: () => state,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    play(from, length, single = false) {
      halt();
      if (!(length > 0) || !Number.isFinite(from)) return;
      once = single; startedAt = host.now(); lastEmit = startedAt;
      emit({ time: from, running: true, from, length });
      handle = host.request(tick);
    },
    seek(time) {
      halt();
      if (!Number.isFinite(time)) return;
      emit({ time: Math.max(0, time), running: false, from: time, length: 0 });
    },
    stop() { halt(); if (state) emit(null); },
  };
}

export function usePreview(preview: MotionPreview): PreviewState | null {
  return useSyncExternalStore(preview.subscribe, preview.get, preview.get);
}

/** The preview belongs to one frozen picture: playing the video or moving to another frame ends it. */
export function usePreviewGuard(engine: VideoEngine | null, preview: MotionPreview): void {
  useEffect(() => {
    if (!engine) return;
    let frame = engine.store.get().frame, path = engine.store.get().file?.path;
    const unsubscribe = engine.store.subscribe((state) => {
      if (state.playing || state.frame !== frame || state.file?.path !== path) { frame = state.frame; path = state.file?.path; if (preview.get()) preview.stop(); }
    });
    return () => { unsubscribe(); preview.stop(); };
  }, [engine, preview]);
}
