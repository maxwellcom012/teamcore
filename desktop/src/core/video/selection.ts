import type { VideoState, VideoStore } from './video-store';
export function selectVideo<T>(store: VideoStore, selector: (state: VideoState) => T, equal: (a: T, b: T) => boolean = Object.is) {
  let selected = selector(store.get());
  const refresh = () => { const next = selector(store.get()); if (!equal(selected, next)) selected = next; return selected; };
  return { get: refresh, subscribe(listener: () => void) { return store.subscribe(() => { const previous = selected; refresh(); if (previous !== selected) listener(); }); } };
}
export function shallowEqual<T extends object>(a: T, b: T) { const keys = Object.keys(a) as (keyof T)[]; return keys.length === Object.keys(b).length && keys.every(key => Object.is(a[key], b[key])); }
/** No clock fields: the shell must not repaint for every decoded video frame. */
export function studioVideo(state: VideoState) {
  const { status, file, durationSeconds, width, height, frameRate, playing, error, playbackFile, switchingSource } = state;
  return { status, file, durationSeconds, width, height, frameRate, playing, error, playbackFile, switchingSource };
}
export function viewerVideo(state: VideoState) { const { status, width, height, zoom, frozen } = state; return { status, width, height, zoom, frozen }; }

export function transportVideo(state: VideoState) { const { status, durationSeconds, frameRate, zoom, frozen, playing, rate, switchingSource, volume, muted } = state; return { status, durationSeconds, frameRate, zoom, frozen, playing, rate, switchingSource, volume, muted }; }
export function frameRateVideo(state: VideoState) { const { status, frameRate, frameRateSource } = state; return { status, frameRate, frameRateSource }; }
export function errorVideo(state: VideoState) { return { error: state.error }; }
/** Full-source repeat must never take over bounded clip/tag/export playback. */
export function canLoopVideo(state: VideoState, activeClip: string | null, tags: number, exporting: boolean) {
  return state.status === 'ready' && state.scope === 'full' && activeClip === null && tags === 0 && !exporting;
}
