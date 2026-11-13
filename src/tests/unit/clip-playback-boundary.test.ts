import { describe, expect, it } from "vitest";
import { ClipPlaybackBoundary, clampPlaybackMs } from "@/lib/matches/clip-playback-boundary";

describe("clip playback boundaries", () => {
  it("allows a manual five-second forward seek beyond 35:22", () => {
    const boundary = new ClipPlaybackBoundary();
    boundary.arm(2_122_000);
    boundary.release();
    const position = clampPlaybackMs(2_122_000 + 5000, 2_900_000);
    expect(position).toBe(2_127_000);
    expect(boundary.stopAt(position)).toBeNull();
  });
  it("allows backward seeking without imposing a lower clip bound", () => {
    expect(clampPlaybackMs(2_117_000 - 5000, 2_900_000)).toBe(2_112_000);
  });
  it("stops replay at its end once, then permits continued playback", () => {
    const boundary = new ClipPlaybackBoundary();
    boundary.arm(2_122_000);
    expect(boundary.stopAt(2_121_000)).toBeNull();
    expect(boundary.stopAt(2_123_000)).toBe(2_122_000);
    expect(boundary.stopAt(2_127_000)).toBeNull();
  });
  it("resumes freely when Play is pressed at the clip end", () => {
    const boundary = new ClipPlaybackBoundary();
    boundary.arm(2_122_000);
    boundary.resume(2_122_000);
    expect(boundary.stopAt(2_127_000)).toBeNull();
  });
  it("keeps the boundary when resuming inside the clip", () => {
    const boundary = new ClipPlaybackBoundary();
    boundary.arm(2_122_000);
    boundary.resume(2_120_000);
    expect(boundary.stopAt(2_123_000)).toBe(2_122_000);
  });
  it("rearms bounded replay after free scrubbing", () => {
    const boundary = new ClipPlaybackBoundary();
    boundary.arm(2_122_000);
    boundary.release();
    boundary.arm(2_122_000);
    expect(boundary.stopAt(2_123_000)).toBe(2_122_000);
  });
  it("bounds playlist selection independently of event replay", () => {
    const boundary = new ClipPlaybackBoundary();
    boundary.arm(15_000);
    boundary.release();
    expect(boundary.stopAt(20_000)).toBeNull();
    boundary.arm(25_000);
    expect(boundary.stopAt(26_000)).toBe(25_000);
  });
  it("clamps manual scrubbing to the full media duration", () => {
    expect(clampPlaybackMs(-5000, 60_000)).toBe(0);
    expect(clampPlaybackMs(65_000, 60_000)).toBe(60_000);
    expect(clampPlaybackMs(35_000, 60_000)).toBe(35_000);
  });
});