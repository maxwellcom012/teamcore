import type { VideoState, VideoStore } from '../video/video-store';
/** Throttles only UI notification. Canonical frame clock, tags and export never use this view. */
export function createPreviewSelection(store: VideoStore, fps: number) {
  let snapshot = store.get();
  const listeners = new Set<() => void>(); let stop: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null; let last = 0;
  const flush = () => { if (timer) clearTimeout(timer); timer = null; last = Date.now(); snapshot = store.get(); listeners.forEach(fn => fn()); };
  const changed = (s: VideoState) => {
    const urgent = !s.playing || s.seeking || s.scrubbing || s.frozen || s.file !== snapshot.file || s.playbackFile !== snapshot.playbackFile || s.status !== snapshot.status;
    if (urgent || Date.now() - last >= 1000 / fps) flush();
    else if (!timer) timer = setTimeout(flush, 1000 / fps - (Date.now() - last));
  };
  return { get: () => snapshot, subscribe(fn: () => void) { listeners.add(fn); if (!stop) { snapshot = store.get(); stop = store.subscribe(changed); } return () => { listeners.delete(fn); if (!listeners.size) { stop?.(); stop = null; if (timer) clearTimeout(timer); timer = null; } }; } };
}
