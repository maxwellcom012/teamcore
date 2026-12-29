import { afterEach, describe, expect, it, vi } from "vitest";
import { createElementVideoEngine, type MediaElement } from "../services/video/element-video-engine";
import { createLogger } from "../core/logger";
import { clampFrame, formatTimecode, frameAt, snapFrameRate, timeOfFrame } from "../core/video/timecode";
import { periodAt, scopeWindow } from "../core/video/periods";
import { createMediaIndex, mediaKey, memoryKeyValueStore } from "../services/video/media-index";

const logger = createLogger({ scope: "test", level: "error", sinks: [] });

class FakeVideo extends EventTarget implements MediaElement {
  duration = 5400; // 90-minute file
  videoWidth = 1920;
  videoHeight = 1080;
  paused = true;
  readyState = 4;
  playbackRate = 1;
  preload = "";
  src = "";
  seeks: number[] = [];
  private t = 0;
  get currentTime() {
    return this.t;
  }
  set currentTime(v: number) {
    this.t = v;
    this.seeks.push(v);
    setTimeout(() => this.dispatchEvent(new Event("seeked")), 5);
  }
  load() {
    if (this.src) setTimeout(() => this.dispatchEvent(new Event("loadedmetadata")), 1);
  }
  async play() {
    this.paused = false;
    this.dispatchEvent(new Event("play"));
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  removeAttribute() {
    this.src = "";
  }
}

const file = { path: "/m/match.mp4", name: "match.mp4", sourceUrl: "asset://m", sizeBytes: 4e9, modifiedAt: 1 };

async function openEngine(fps = 25) {
  const video = new FakeVideo();
  const engine = createElementVideoEngine(video, logger, { frameRate: fps });
  const opened = await engine.open(file);
  expect(opened.ok).toBe(true);
  return { video, engine };
}

afterEach(() => vi.useRealTimers());

describe("timecode", () => {
  it("maps times to frames without boundary drift", () => {
    expect(frameAt(1, 25)).toBe(25);
    expect(frameAt(timeOfFrame(1234, 29.97), 29.97)).toBe(1234);
    for (let f = 0; f < 5000; f += 137) expect(frameAt(timeOfFrame(f, 50), 50)).toBe(f);
    expect(clampFrame(999999, 10, 25)).toBe(249);
    expect(snapFrameRate(24.96)).toBe(25);
    expect(snapFrameRate(59.9)).toBe(59.94);
    expect(formatTimecode(61 + 12 / 25, 25)).toBe("00:01:01:12");
  });

  it("resolves halves and scope windows", () => {
    const marks = { first_half: 120, second_half: 3200 };
    expect(periodAt(60, marks, 6000)).toBeNull();
    expect(periodAt(3300, marks, 6000)).toBe("second_half");
    expect(scopeWindow("first_half", marks, 6000)).toEqual({ start: 120, end: 3200 });
    expect(scopeWindow("full", marks, 6000)).toEqual({ start: 0, end: 6000 });
  });
});

describe("element video engine", () => {
  it("opens with metadata only and publishes state outside React", async () => {
    const { engine, video } = await openEngine();
    expect(video.preload).toBe("metadata");
    const s = engine.store.get();
    expect(s.status).toBe("ready");
    expect(s.durationSeconds).toBe(5400);
    expect(s.frameRate).toBe(25);
  });

  it("steps exactly one frame at a time, forward and back", async () => {
    const { engine } = await openEngine(25);
    await engine.seekFrame(1000);
    expect(engine.frameClock().frame).toBe(1000);
    for (let i = 1; i <= 10; i += 1) {
      const r = await engine.stepFrames(1);
      expect(r.ok && r.value).toBe(1000 + i);
    }
    await engine.stepFrames(-3);
    expect(engine.frameClock().frame).toBe(1007);
    await engine.stepFrames(-100000);
    expect(engine.frameClock().frame).toBe(0);
  });

  it("coalesces scrub seeks so dragging never queues up", async () => {
    const { engine, video } = await openEngine();
    video.seeks = [];
    for (let i = 0; i < 200; i += 1) engine.scrub(i * 10);
    expect(engine.store.get().currentTime).toBe(1990);
    await engine.endScrub();
    // first + latest queued + final exact seek; not 200 decodes
    expect(video.seeks.length).toBeLessThanOrEqual(3);
    expect(engine.store.get().currentTime).toBe(1990);
    expect(engine.store.get().scrubbing).toBe(false);
  });

  it("freezes instantly and resumes after the chosen hold", async () => {
    const { engine, video } = await openEngine();
    await engine.play();
    vi.useFakeTimers();
    engine.freeze(3000);
    expect(video.paused).toBe(true);
    expect(engine.store.get().frozen).toBe(true);
    vi.advanceTimersByTime(2999);
    expect(video.paused).toBe(true);
    vi.advanceTimersByTime(1);
    expect(engine.store.get().frozen).toBe(false);
    expect(video.paused).toBe(false);
  });

  it("supports ±5 s, rate, zoom limits, periods and scope seeking", async () => {
    const { engine } = await openEngine();
    await engine.seek(100);
    await engine.stepSeconds(5);
    expect(engine.currentTime()).toBe(105);
    await engine.stepSeconds(-500);
    expect(engine.currentTime()).toBe(0);
    engine.setRate(0.5);
    expect(engine.store.get().rate).toBe(0.5);
    engine.setZoom({ scale: 20, x: 5, y: -5 });
    expect(engine.store.get().zoom).toEqual({ scale: 8, x: 0.4375, y: -0.4375 });
    engine.setPeriodMark("first_half", 60);
    engine.setPeriodMark("second_half", 3000);
    await engine.selectScope("second_half");
    expect(engine.currentTime()).toBe(3000);
  });

  it("notifies subscribers (annotation tools) of every frame change", async () => {
    const { engine } = await openEngine();
    const frames: number[] = [];
    engine.store.subscribe((s) => frames.push(s.frame));
    await engine.seekFrame(10);
    await engine.stepFrames(1);
    expect(frames).toContain(10);
    expect(frames.at(-1)).toBe(11);
  });
});

describe("media index", () => {
  it("remembers files and persists only metadata", async () => {
    const kv = memoryKeyValueStore();
    const index = createMediaIndex(kv, logger, { debounceMs: 0 });
    const key = mediaKey(file);
    index.upsert({
      key,
      path: file.path,
      name: file.name,
      sizeBytes: file.sizeBytes,
      modifiedAt: file.modifiedAt,
      durationSeconds: 5400,
      width: 1920,
      height: 1080,
      frameRate: 25,
      frameRateSource: "measured",
      periodMarks: { first_half: 60 },
      lastPositionSeconds: 10,
      lastOpenedAt: new Date().toISOString(),
    });
    index.patch(key, { lastPositionSeconds: 42 });
    await index.flush();
    const reloaded = createMediaIndex(kv, logger);
    await reloaded.load();
    expect(reloaded.get(key)?.lastPositionSeconds).toBe(42);
    expect(reloaded.get(key)?.periodMarks.first_half).toBe(60);
    expect(mediaKey({ ...file, modifiedAt: 2 })).not.toBe(key);
  });
});

describe('proxy preview source switching', () => {
  const proxy = { path: '/cache/proxy.mp4', name: 'proxy.mp4', sourceUrl: 'asset://proxy' };
  it('preserves original identity, exact position, FPS, scope, zoom and play state', async () => {
    const { video, engine } = await openEngine(25); engine.setRate(1.5); engine.setPeriodMark('second_half',3000); engine.setZoom({ scale: 2, x: 0.1, y: 0 }); await engine.seekFrame(1000); await engine.play(); const before = engine.store.get(); expect((await engine.switchSource(proxy)).ok).toBe(true); const state = engine.store.get(); expect(state.file).toBe(file); expect(state.playbackFile).toBe(proxy); expect(state.frame).toBe(before.frame); expect(state.periodMarks).toBe(before.periodMarks); expect(state.zoom).toBe(before.zoom); expect(state.scope).toBe(before.scope); expect(state.durationSeconds).toBe(5400); expect(state.width).toBe(1920); expect(state.frameRate).toBe(25); expect(state.playing).toBe(true); expect(video.playbackRate).toBe(1.5); expect(video.src).toBe('asset://proxy'); await engine.switchSource(null); expect(engine.store.get().file).toBe(file); expect(engine.store.get().playbackFile).toBeNull(); expect(engine.store.get().frame).toBe(1000); engine.close();
  });
  it('samples actual element position even when the paused compositor clock lags', async () => { const { video, engine } = await openEngine(25); await engine.seekFrame(100); engine.store.set({ currentTime: 0 }); const actual = video.currentTime; await engine.switchSource(proxy); expect(video.currentTime).toBe(actual); engine.close(); });
  it('retains original frame navigation after switching', async () => { const { engine } = await openEngine(50); await engine.seekFrame(500); await engine.switchSource(proxy); await engine.stepFrames(3); expect(engine.frameClock().frame).toBe(503); await engine.switchSource(null); expect(engine.frameClock().frame).toBe(503); engine.close(); });
  it('restores original playback when proxy metadata fails', async () => { const { video, engine } = await openEngine(); await engine.seekFrame(500); const load = video.load.bind(video); video.load = () => { if (video.src === 'asset://proxy') setTimeout(() => video.dispatchEvent(new Event('error')),1); else load(); }; expect((await engine.switchSource(proxy)).ok).toBe(false); expect(video.src).toBe(file.sourceUrl); expect(engine.store.get().file).toBe(file); expect(engine.store.get().status).toBe('ready'); expect(engine.frameClock().frame).toBe(500); engine.close(); });
  it('never resets project status to empty or loading while switching', async () => { const { engine } = await openEngine(); const states: string[] = []; const stop = engine.store.subscribe(s => states.push(s.status)); await engine.switchSource(proxy); expect(states.every(s => s === 'ready')).toBe(true); stop(); engine.close(); });
  it('rejects inaccurate proxy seeks and restores the original', async () => { const { video, engine } = await openEngine(); await engine.seekFrame(100); Object.defineProperty(video, 'currentTime', { get: () => video.seeks.at(-1) ?? 0, set: (time: number) => { video.seeks.push(video.src === 'asset://proxy' ? 0 : time); setTimeout(() => video.dispatchEvent(new Event('seeked')),1); } }); expect((await engine.switchSource(proxy)).ok).toBe(false); expect(engine.store.get().playbackFile).toBeNull(); expect(engine.store.get().status).toBe('ready'); engine.close(); });
  it('blocks source changes during freeze instead of altering graphic timing', async () => { const { engine } = await openEngine(); engine.freeze(1000); expect((await engine.switchSource(proxy)).ok).toBe(false); expect(engine.store.get().playbackFile).toBeNull(); engine.close(); });
});
