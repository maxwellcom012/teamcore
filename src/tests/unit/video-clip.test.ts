import { describe, expect, it } from "vitest";
import {
  DEFAULT_CLIP_ROLL,
  MIN_CLIP_MS,
  computeClipWindow,
  hasVideoTiming,
  resolveClip,
  resolveClipSource,
} from "@/lib/matches/video-clip";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";
import type { VideoSourceRow } from "@/lib/matches/video-sync";

const source = (over: Partial<VideoSourceRow>): VideoSourceRow =>
  ({
    id: "src-1",
    match_id: "m1",
    period: "first_half",
    kind: "external_url",
    source_url: "https://cdn.test/first.mp4",
    file_name: null,
    duration_ms: 3_000_000,
    offset_ms: 0,
  }) as unknown as VideoSourceRow;

const event = (over: Partial<OverlayEvent> = {}): OverlayEvent => ({
  id: "e1",
  event_type: "pass",
  outcome: "successful",
  minute: 33,
  second: 24,
  period: "first_half",
  player_id: null,
  related_player_id: null,
  possession_id: null,
  video_source_id: "src-1",
  video_start_ms: 2_004_000,
  video_end_ms: 2_005_200,
  ...over,
});

const noUrl = () => null;

describe("video-clip", () => {
  it("pads the stored window without changing the event timestamps", () => {
    const clip = resolveClip({ event: event(), sources: [source({})], sessionUrl: noUrl });
    expect(clip.status).toBe("ready");
    expect(clip.eventStartMs).toBe(2_004_000);
    expect(clip.eventEndMs).toBe(2_005_200);
    expect(clip.playStartMs).toBe(2_004_000 - DEFAULT_CLIP_ROLL.preRollMs);
    expect(clip.playEndMs).toBe(2_005_200 + DEFAULT_CLIP_ROLL.postRollMs);
  });

  it("gives instant events a watchable window", () => {
    const w = computeClipWindow(10_000, null, { preRollMs: 0, postRollMs: 0 });
    expect(w.playEndMs - w.playStartMs).toBeGreaterThanOrEqual(MIN_CLIP_MS);
  });

  it("clamps to the media duration", () => {
    const w = computeClipWindow(9_500, 9_800, DEFAULT_CLIP_ROLL, 10_000);
    expect(w.playEndMs).toBe(10_000);
  });

  it("falls back to the period source when the id is unknown", () => {
    const s = source({});
    expect(resolveClipSource(event({ video_source_id: "gone" }), [s])?.id).toBe("src-1");
    expect(resolveClipSource(event({ video_source_id: null, period: "second_half" }), [s])).toBeNull();
  });

  it("reports events tagged without video", () => {
    const e = event({ video_start_ms: null, video_end_ms: null });
    expect(hasVideoTiming(e)).toBe(false);
    expect(resolveClip({ event: e, sources: [source({})], sessionUrl: noUrl }).status).toBe(
      "no-timing",
    );
  });

  it("reports a missing half and a missing local file distinctly", () => {
    expect(resolveClip({ event: event(), sources: [], sessionUrl: noUrl }).status).toBe("no-source");
    const local = { ...source({}), kind: "local_file", source_url: null } as VideoSourceRow;
    expect(resolveClip({ event: event(), sources: [local], sessionUrl: noUrl }).status).toBe(
      "local-missing",
    );
    expect(
      resolveClip({ event: event(), sources: [local], sessionUrl: () => "blob:x" }).status,
    ).toBe("ready");
  });
});
