import { beforeEach, describe, expect, it } from "vitest";
import {
  SEEK_STEP_MS,
  floorToMinuteSecond,
  formatTaggingTime,
  resolveTaggingTime,
  videoMsToElapsedMs,
} from "@/lib/matches/tagging-time";
import {
  enqueueEvent,
  flushOutbox,
  readOutbox,
  clearOutbox,
} from "@/lib/matches/event-outbox";

describe("tagging time — video is the single source of truth", () => {
  it("derives the match clock from the video position in the first half", () => {
    const t = resolveTaggingTime({
      period: "first_half",
      videoMs: 12 * 60_000 + 6_400,
      clockOffsetMs: 0,
      videoSourceId: "src-1",
      videoDurationMs: 3_000_000,
      manualElapsedMs: 11 * 60_000 + 15_000, // drifted manual clock is ignored
    });
    expect(t.source).toBe("video");
    expect(t.minute).toBe(12);
    expect(t.second).toBe(6);
    expect(t.videoMs).toBe(12 * 60_000 + 6_400);
  });

  it("maps second-half video time onto match minutes (45+)", () => {
    const t = resolveTaggingTime({
      period: "second_half",
      videoMs: 5 * 60_000 + 30_000,
      clockOffsetMs: 45 * 60_000,
      videoSourceId: "src-2",
      videoDurationMs: null,
      manualElapsedMs: 0,
    });
    expect(t.minute).toBe(50);
    expect(t.second).toBe(30);
    expect(t.clockMs).toBe((50 * 60 + 30) * 1000);
  });

  it("honours a source offset so 00:00 of the file is not kickoff", () => {
    // File starts 30s before kickoff → video 00:40 is match 00:10.
    expect(videoMsToElapsedMs(40_000, -30_000, "first_half")).toBe(10_000);
  });

  it("falls back to the manual clock when no video is attached", () => {
    const t = resolveTaggingTime({
      period: "first_half",
      videoMs: null,
      clockOffsetMs: 0,
      videoSourceId: null,
      videoDurationMs: null,
      manualElapsedMs: 61_900,
    });
    expect(t.source).toBe("manual");
    expect(t.minute).toBe(1);
    expect(t.second).toBe(1);
    expect(t.videoMs).toBeNull();
    expect(t.videoSourceId).toBeNull();
  });

  it("uses FLOOR as the one rounding rule everywhere", () => {
    expect(floorToMinuteSecond(59_999, "first_half")).toEqual({ minute: 0, second: 59 });
    expect(formatTaggingTime(59_999, "first_half")).toBe("00:59");
    expect(formatTaggingTime(0, "second_half")).toBe("45:00");
  });

  it("keeps a sane keyboard/button seek step", () => {
    expect(SEEK_STEP_MS).toBe(5000);
  });
});

describe("tagging autosave outbox", () => {
  beforeEach(() => clearOutbox("m1"));

  it("queues a failed tag with its frozen timestamps", () => {
    enqueueEvent("m1", { match_id: "m1", minute: 33, second: 24, video_start_ms: 2_004_000 });
    const queued = readOutbox("m1");
    expect(queued).toHaveLength(1);
    expect(queued[0]!.payload["video_start_ms"]).toBe(2_004_000);
  });

  it("flushes queued tags unchanged and clears them", async () => {
    enqueueEvent("m1", { minute: 1, second: 2 });
    enqueueEvent("m1", { minute: 3, second: 4 });
    const sentPayloads: unknown[] = [];
    const res = await flushOutbox("m1", async (p) => {
      sentPayloads.push(p);
    });
    expect(res).toEqual({ sent: 2, failed: 0 });
    expect(sentPayloads).toEqual([
      { minute: 1, second: 2 },
      { minute: 3, second: 4 },
    ]);
    expect(readOutbox("m1")).toHaveLength(0);
  });

  it("keeps tags queued while the network is still down", async () => {
    enqueueEvent("m1", { minute: 5, second: 6 });
    const res = await flushOutbox("m1", async () => {
      throw new Error("offline");
    });
    expect(res.sent).toBe(0);
    expect(readOutbox("m1")).toHaveLength(1);
    expect(readOutbox("m1")[0]!.attempts).toBe(1);
  });
});
