import { describe, expect, it } from "vitest";

import {
  MEDIA_ERR_ABORTED,
  MEDIA_ERR_DECODE,
  MEDIA_ERR_NETWORK,
  MEDIA_ERR_SRC_NOT_SUPPORTED,
  VideoSeekController,
  classifyMediaError,
  needsSourceChange,
  type SeekableMedia,
} from "@/lib/matches/video-seek-controller";

/** Fake media element that mimics browser seek/metadata timing. */
class FakeMedia implements SeekableMedia {
  duration = 3600;
  readyState = 0;
  paused = true;
  preload = "metadata";
  loadCalls = 0;
  playCalls = 0;
  srcAssignments = 0;
  seekTargets: number[] = [];
  private srcValue = "";
  private listeners = new Map<string, Set<(ev?: unknown) => void>>();
  private time = 0;
  /** When false, metadata never arrives (simulates in-flight loading). */
  autoMetadata = true;

  get src() {
    return this.srcValue;
  }
  set src(next: string) {
    this.srcValue = next;
    this.srcAssignments += 1;
    this.readyState = 0;
    this.time = 0;
    if (this.autoMetadata) {
      setTimeout(() => {
        this.readyState = 1;
        this.emit("loadedmetadata");
      }, 0);
    }
  }

  get currentTime() {
    return this.time;
  }
  set currentTime(next: number) {
    this.time = next;
    this.seekTargets.push(next);
    setTimeout(() => this.emit("seeked"), 0);
  }

  load() {
    this.loadCalls += 1;
  }
  async play() {
    this.playCalls += 1;
    this.paused = false;
  }
  pause() {
    this.paused = true;
  }
  addEventListener(type: string, listener: (ev?: unknown) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }
  removeEventListener(type: string, listener: (ev?: unknown) => void) {
    this.listeners.get(type)?.delete(listener);
  }
  emit(type: string) {
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener();
  }
  deliverMetadata() {
    this.readyState = 1;
    this.emit("loadedmetadata");
  }
}

const URL_A = "https://media.example.com/first-half.mp4";
const URL_B = "https://media.example.com/second-half.mp4";

function makeController(media: FakeMedia) {
  return new VideoSeekController(media, { preloadOnDemand: "auto", waitTimeoutMs: 1000 });
}

describe("needsSourceChange", () => {
  it("only reports a change for a different file", () => {
    expect(needsSourceChange("", URL_A)).toBe(true);
    expect(needsSourceChange(URL_A, URL_A)).toBe(false);
    expect(needsSourceChange(URL_A, URL_B)).toBe(true);
  });
});

describe("event seeking", () => {
  it("A. seeks to an event at 14:30 and starts playback", async () => {
    const media = new FakeMedia();
    const ctl = makeController(media);
    const outcome = await ctl.requestSeek({ url: URL_A, targetMs: 870_000, autoplay: true });
    expect(outcome).toEqual({ status: "playing", positionMs: 870_000 });
    expect(media.srcAssignments).toBe(1);
    expect(media.loadCalls).toBe(0);
    expect(media.preload).toBe("auto");
  });

  it("B + C + I. later events on the same video only move currentTime", async () => {
    const media = new FakeMedia();
    const ctl = makeController(media);
    await ctl.requestSeek({ url: URL_A, targetMs: 870_000, autoplay: true });
    await ctl.requestSeek({ url: URL_A, targetMs: 1_200_000, autoplay: true });
    await ctl.requestSeek({ url: URL_A, targetMs: 300_000, autoplay: true });
    expect(media.srcAssignments).toBe(1);
    expect(media.loadCalls).toBe(0);
    expect(media.seekTargets).toEqual([870, 1200, 300]);
  });

  it("D. rapid clicks: only the newest request wins, pipeline is not restarted", async () => {
    const media = new FakeMedia();
    const ctl = makeController(media);
    const first = ctl.requestSeek({ url: URL_A, targetMs: 870_000, autoplay: true });
    const second = ctl.requestSeek({ url: URL_A, targetMs: 1_200_000, autoplay: true });
    const third = ctl.requestSeek({ url: URL_A, targetMs: 300_000, autoplay: true });
    const results = await Promise.all([first, second, third]);
    expect(results[0]?.status).toBe("stale");
    expect(results[1]?.status).toBe("stale");
    expect(results[2]).toEqual({ status: "playing", positionMs: 300_000 });
    expect(media.srcAssignments).toBe(1);
    expect(media.loadCalls).toBe(0);
  });

  it("E. seeking while the initial load is still in progress waits, then seeks once", async () => {
    const media = new FakeMedia();
    media.autoMetadata = false;
    const ctl = makeController(media);
    const pending = ctl.requestSeek({ url: URL_A, targetMs: 870_000, autoplay: false });
    expect(ctl.phase).toBe("seeking");
    expect(media.seekTargets).toEqual([]);
    media.deliverMetadata();
    const outcome = await pending;
    expect(outcome).toEqual({ status: "landed", positionMs: 870_000 });
    expect(media.seekTargets).toEqual([870]);
    expect(media.loadCalls).toBe(0);
  });

  it("H. an event from another video changes the source exactly once", async () => {
    const media = new FakeMedia();
    const ctl = makeController(media);
    await ctl.requestSeek({ url: URL_A, targetMs: 870_000, autoplay: false });
    await ctl.requestSeek({ url: URL_B, targetMs: 120_000, autoplay: false });
    await ctl.requestSeek({ url: URL_B, targetMs: 240_000, autoplay: false });
    expect(media.srcAssignments).toBe(2);
    expect(media.src).toBe(URL_B);
    expect(media.loadCalls).toBe(0);
  });

  it("clamps a target beyond the video duration instead of failing", async () => {
    const media = new FakeMedia();
    media.duration = 100;
    const ctl = makeController(media);
    const outcome = await ctl.requestSeek({ url: URL_A, targetMs: 500_000, autoplay: false });
    expect(outcome).toEqual({ status: "landed", positionMs: 100_000 });
  });
});

describe("F. error handling never reloads on recoverable events", () => {
  it("treats abort as recoverable", () => {
    const media = new FakeMedia();
    const ctl = makeController(media);
    const verdict = ctl.handleMediaError(MEDIA_ERR_ABORTED);
    expect(verdict.fatal).toBe(false);
    expect(media.loadCalls).toBe(0);
  });

  it("treats a network error during a seek as recoverable", () => {
    expect(
      classifyMediaError(MEDIA_ERR_NETWORK, {
        seeking: true,
        switchingSource: false,
        hasData: false,
      }).fatal,
    ).toBe(false);
  });

  it("treats a network error with buffered data as recoverable", () => {
    expect(
      classifyMediaError(MEDIA_ERR_NETWORK, {
        seeking: false,
        switchingSource: false,
        hasData: true,
      }).fatal,
    ).toBe(false);
  });

  it("treats a dead connection with no data as fatal", () => {
    const verdict = classifyMediaError(MEDIA_ERR_NETWORK, {
      seeking: false,
      switchingSource: false,
      hasData: false,
    });
    expect(verdict.fatal).toBe(true);
    expect(verdict.message).toContain("connection dropped");
  });

  it("treats decode and unsupported source as fatal", () => {
    const ctx = { seeking: false, switchingSource: false, hasData: true };
    expect(classifyMediaError(MEDIA_ERR_DECODE, ctx).fatal).toBe(true);
    expect(classifyMediaError(MEDIA_ERR_SRC_NOT_SUPPORTED, ctx).fatal).toBe(true);
  });

  it("does not reset the position after a recoverable error mid-playback", async () => {
    const media = new FakeMedia();
    const ctl = makeController(media);
    await ctl.requestSeek({ url: URL_A, targetMs: 870_000, autoplay: true });
    ctl.handleMediaError(MEDIA_ERR_ABORTED);
    expect(media.currentTime).toBe(870);
    expect(media.loadCalls).toBe(0);
  });
});

describe("G. closing and reopening keeps the same media element and source", () => {
  it("reuses the element and never reassigns the same URL", async () => {
    const media = new FakeMedia();
    const ctl = makeController(media);
    await ctl.requestSeek({ url: URL_A, targetMs: 870_000, autoplay: true });
    // Dialog closed: pause + cancel pending work, element stays alive.
    media.pause();
    ctl.cancelPending();
    // Dialog reopened on another event from the same file.
    const outcome = await ctl.requestSeek({ url: URL_A, targetMs: 1_200_000, autoplay: true });
    expect(outcome).toEqual({ status: "playing", positionMs: 1_200_000 });
    expect(media.srcAssignments).toBe(1);
    expect(media.loadCalls).toBe(0);
  });
});
