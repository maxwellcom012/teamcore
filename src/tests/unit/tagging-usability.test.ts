import { describe, expect, it } from "vitest";
import { receiverRequired, findByJersey } from "@/lib/matches/receiver-requirement";
import { directionWarning } from "@/lib/matches/tagging-direction";
import { summarizeHalfQuality } from "@/lib/matches/half-quality";

describe("receiver requirement", () => {
  it("requires a receiver for passing actions inside a guided sequence", () => {
    expect(receiverRequired("cross", true)).toBe(true);
    expect(receiverRequired("long_ball", true)).toBe(true);
  });
  it("never invents a receiver for non-passing actions", () => {
    expect(receiverRequired("shot", true)).toBe(false);
    // A played restart inside a sequence DOES hand the ball to a teammate, so
    // it is asked for a receiver; a defensive clearance never is.
    expect(receiverRequired("clearance", true)).toBe(false);
    expect(receiverRequired("throw_in", true)).toBe(true);
  });
  it("finds a teammate by shirt number and skips the actor", () => {
    const roster = [
      { id: "a", jersey_number: 10 },
      { id: "b", jersey_number: 10 },
    ];
    expect(findByJersey(roster, 10, "a")?.id).toBe("b");
    expect(findByJersey(roster, 7)).toBeNull();
  });
});

describe("attacking-direction warning", () => {
  it("warns when a shot is drawn in our own half", () => {
    expect(directionWarning({ eventType: "shot", xEnd: 20, attackingLeft: false })).toMatch(
      /own half/,
    );
    expect(directionWarning({ eventType: "shot", xEnd: 80, attackingLeft: true })).toMatch(
      /own half/,
    );
  });
  it("stays silent when the shot points at the opponent goal", () => {
    expect(directionWarning({ eventType: "shot", xEnd: 92, attackingLeft: false })).toBeNull();
    expect(directionWarning({ eventType: "shot", xEnd: 8, attackingLeft: true })).toBeNull();
  });
  it("never judges non-finishing actions or untagged points", () => {
    expect(directionWarning({ eventType: "pass", xEnd: 10 })).toBeNull();
    expect(directionWarning({ eventType: "shot", xEnd: null, xStart: null })).toBeNull();
  });
});

describe("per-half readiness", () => {
  it("counts only what is genuinely missing", () => {
    const rows = summarizeHalfQuality([
      { period: "first_half", event_type: "pass", x_start: 10, related_player_id: "b", video_start_ms: 1 },
      { period: "first_half", event_type: "pass", x_start: null, related_player_id: null, video_start_ms: null },
      { period: "second_half", event_type: "recovery", x_start: 40, video_start_ms: 5 },
    ]);
    const first = rows.find((r) => r.period === "first_half")!;
    expect(first.total).toBe(2);
    expect(first.missingStart).toBe(1);
    expect(first.missingReceiver).toBe(1);
    expect(first.missingVideo).toBe(1);
    expect(first.clean).toBe(false);
    expect(rows.find((r) => r.period === "second_half")!.clean).toBe(true);
  });
});
