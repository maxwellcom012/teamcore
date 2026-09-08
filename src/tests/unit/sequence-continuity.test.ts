import { describe, expect, it } from "vitest";
import { possessionGap, receiverBreaksContinuity } from "@/lib/sequences/sequence-continuity";
import { reconstructSequences } from "@/lib/sequences";
import type { SequenceInputEvent } from "@/lib/sequences";

const base = (o: Partial<SequenceInputEvent>): SequenceInputEvent =>
  ({
    id: o.id ?? "e",
    match_id: "m",
    period: "first_half",
    side: "own",
    event_type: "pass",
    outcome: "successful",
    minute: 1,
    second: 0,
    deleted_at: null,
    ...o,
  }) as SequenceInputEvent;

describe("possessionGap", () => {
  it("proves a gap from video time", () => {
    const v = possessionGap(
      base({ id: "a", video_start_ms: 1000, video_end_ms: 2000 }),
      base({ id: "b", video_start_ms: 60_000 }),
    );
    expect(v.broken).toBe(true);
    expect(v.source).toBe("video");
  });

  it("keeps consecutive actions together", () => {
    const v = possessionGap(
      base({ id: "a", video_start_ms: 1000, video_end_ms: 2000 }),
      base({ id: "b", video_start_ms: 4000 }),
    );
    expect(v.broken).toBe(false);
  });

  it("never invents a gap from coarse minute/second data", () => {
    const v = possessionGap(base({ id: "a", minute: 1 }), base({ id: "b", minute: 40 }));
    expect(v.broken).toBe(false);
    expect(v.gapSeconds).toBeNull();
    expect(v.source).toBe("none");
  });

  it("receiver mismatch alone does not break continuity", () => {
    const prev = base({ id: "a", player_id: "p1", related_player_id: "p2" });
    const next = base({ id: "b", player_id: "p9" });
    expect(receiverBreaksContinuity(prev, next, possessionGap(prev, next))).toBe(false);
  });
});

describe("reconstruction splits on a proven timing gap", () => {
  it("does not fuse two far-apart passes into one sequence", () => {
    const { sequences } = reconstructSequences({ events: [
      base({ id: "a", video_start_ms: 5_000, video_end_ms: 6_000, x_start: 20, y_start: 50 }),
      base({ id: "b", video_start_ms: 7_000, video_end_ms: 8_000, x_start: 35, y_start: 50 }),
      base({ id: "c", video_start_ms: 600_000, x_start: 30, y_start: 50 }),
    ], orientation: { firstHalf: "btt", secondHalf: "ttb", extraTimeFirst: "btt", extraTimeSecond: "ttb" } });
    expect(sequences.length).toBe(2);
    expect(sequences[0]!.end_reason).toBe("possession_gap");
    expect(sequences[0]!.event_count).toBe(2);
  });
});
