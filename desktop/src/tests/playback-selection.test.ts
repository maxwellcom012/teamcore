import { describe, expect, it } from 'vitest';
import { createVideoStore } from '../core/video/video-store';
import { selectVideo, shallowEqual, studioVideo, viewerVideo, transportVideo, frameRateVideo, errorVideo, canLoopVideo } from '../core/video/selection';

describe('playback clock isolation', () => {
  it('preserves 600 exact frame notifications without repainting static consumers', () => {
    const store = createVideoStore(); let clock = 0; store.subscribe(() => clock++);
    const counts = [0, 0, 0, 0, 0];
    const stops = [studioVideo, viewerVideo, transportVideo, frameRateVideo, errorVideo].map((selector, i) => selectVideo(store, selector as typeof studioVideo, shallowEqual).subscribe(() => counts[i]++));
    for (let frame = 1; frame <= 600; frame++) store.set({ currentTime: frame / 25 });
    expect(clock).toBe(600); expect(counts).toEqual([0, 0, 0, 0, 0]); expect(store.get().frame).toBe(600);
    store.set({ status: 'ready' }); expect(counts.slice(0, 4)).toEqual([1, 1, 1, 1]);
    store.set({ error: 'Failed' }); expect(counts[4]).toBe(1); stops.forEach(stop => stop());
  });
  it('selective snapshots remain stable while the clock advances and refresh after unsubscribed changes', () => {
    const store = createVideoStore(); const selected = selectVideo(store, studioVideo, shallowEqual); const first = selected.get();
    store.set({ currentTime: 3 }); expect(selected.get()).toBe(first);
    store.set({ width: 1920 }); expect(selected.get().width).toBe(1920); expect(selected.get()).not.toBe(first);
  });
});

it('loops only ready full-source playback, never clips, tags, period playback or export', () => {
  const state = { ...createVideoStore().get(), status: 'ready' as const };
  expect(canLoopVideo(state, null, 0, false)).toBe(true);
  expect(canLoopVideo(state, 'clip', 0, false)).toBe(false);
  expect(canLoopVideo(state, null, 1, false)).toBe(false);
  expect(canLoopVideo(state, null, 0, true)).toBe(false);
  expect(canLoopVideo({ ...state, scope: 'first_half' }, null, 0, false)).toBe(false);
  expect(canLoopVideo({ ...state, status: 'loading' }, null, 0, false)).toBe(false);
});
