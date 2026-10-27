import { describe, expect, it } from "vitest";
import { evaluatePair, hypothesisOrder } from "../validation/ordering-evidence";
import { compareSequenceEvents, orderSequenceEvents } from "@/lib/sequences/sequence-ordering";
import type { SequenceInputEvent } from "@/lib/sequences/sequence-types";

function event(id: string, type = "pass", extra: Partial<SequenceInputEvent> = {}): SequenceInputEvent {
  return { id, match_id: "match", period: "first_half", minute: 10, second: 5, side: "own", player_id: "p1", event_type: type, outcome: "unsuccessful", ...extra };
}

describe("isolated event-ordering evidence gate", () => {
  for (const actionType of ["pass", "dribble"]) for (const tagType of ["turnover_lost", "foul_committed", "offside", "corner_conceded"]) {
    for (const player of ["p1", "p2", null]) for (const ids of [["a", "z"], ["z", "a"]]) {
      it(`${actionType}/${tagType}, player=${player}, IDs=${ids.join("/")}: identity is not incident evidence`, () => {
        const action = event(ids[0] ?? "a", actionType);
        const tag = event(ids[1] ?? "z", tagType, { player_id: player });
        expect(evaluatePair(action, tag).verdict).toBe("uncertain");
        expect(evaluatePair(action, tag).chronology).toBe("uncertain");
      });
    }
  }
  it("two same-player incidents separated by a regain stay separate", () => {
    const a = event("a"); const regain = event("b", "turnover_won", { outcome: "successful" }); const t = event("c", "turnover_lost");
    expect(evaluatePair(a, t, [regain]).verdict).toBe("separate");
    expect(hypothesisOrder([t, regain, a]).map(e => e.id)).toEqual(["c", "b", "a"]);
  });
  it("distinct incidents without an evidenced separator remain uncertain, not merged", () => {
    expect(evaluatePair(event("a"), event("b", "turnover_lost", { player_id: "p2" })).verdict).toBe("uncertain");
  });
  it("common-source video orders records but alone cannot establish one incident", () => {
    const a = event("z", "pass", { video_start_ms: 1000, video_source_id: "s" });
    const t = event("a", "turnover_lost", { video_start_ms: 2000, video_source_id: "s" });
    expect(evaluatePair(a, t)).toMatchObject({ verdict: "uncertain", chronology: "video" });
    expect(hypothesisOrder(orderSequenceEvents([t, a])).map(e => e.id)).toEqual(["z", "a"]);
  });
  it("explicit different-player parent link establishes linkage, not verified footage", () => {
    expect(evaluatePair(event("z"), event("a", "turnover_lost", { player_id: "p2", parent_event_id: "z" })).verdict).toBe("explicit_link");
  });
  it("mixed video/no-video remains uncertain", () => {
    expect(evaluatePair(event("a", "pass", { video_start_ms: 1000 }), event("b", "turnover_lost")).verdict).toBe("uncertain");
  });
  it("different video sources are not comparable", () => {
    expect(evaluatePair(event("a", "pass", { video_start_ms: 1000, video_source_id: "s1" }), event("b", "turnover_lost", { video_start_ms: 2000, video_source_id: "s2" })).chronology).toBe("uncertain");
  });
  it("conflicting video and clock time remains uncertain even with a parent link", () => {
    expect(evaluatePair(event("a", "pass", { video_start_ms: 1000, video_source_id: "s", clock_ms: 2000 }), event("b", "turnover_lost", { video_start_ms: 2000, video_source_id: "s", clock_ms: 1000, parent_event_id: "a" })).verdict).toBe("uncertain");
  });
  it("tagged_at and created_at never establish on-pitch chronology", () => {
    expect(evaluatePair(event("a", "pass", { tagged_at: "2026-10-23T01:00:00Z" }), event("b", "turnover_lost", { created_at: "2026-10-23T01:01:00Z" })).chronology).toBe("uncertain");
  });
  it("clock-only timing orders records, not incident linkage", () => {
    expect(evaluatePair(event("a", "pass", { clock_ms: 1000 }), event("b", "turnover_lost", { clock_ms: 2000 }))).toMatchObject({ verdict: "uncertain", chronology: "clock" });
  });
  it("missing/invalid timestamps cannot establish chronology", () => {
    expect(evaluatePair(event("a", "pass", { minute: null, second: null, tagged_at: "invalid" }), event("b", "turnover_lost", { minute: null, second: null })).chronology).toBe("uncertain");
  });
  it("fixed group rank is deterministic across input shuffles and does not mutate rows", () => {
    const rows = [event("a", "turnover_lost"), event("z"), event("m", "note")]; const original = JSON.stringify(rows);
    const run = (r: SequenceInputEvent[]) => hypothesisOrder(orderSequenceEvents(r)).map(e => e.id);
    expect(run(rows)).toEqual(["m", "z", "a"]);
    expect(run([...rows].reverse())).toEqual(run(rows));
    expect(run([rows[1], rows[2], rows[0]].filter((e): e is SequenceInputEvent => Boolean(e)))).toEqual(run(rows));
    expect(JSON.stringify(rows)).toBe(original);
  });
  it("documents a pair-dependent comparator cycle without changing the shared rule", () => {
    const a = event("a", "pass", { minute: 1, video_start_ms: 3000 });
    const b = event("b", "pass", { minute: 2 });
    const c = event("c", "pass", { minute: 3, video_start_ms: 1000 });
    expect(compareSequenceEvents(a, b)).toBeLessThan(0);
    expect(compareSequenceEvents(b, c)).toBeLessThan(0);
    expect(compareSequenceEvents(c, a)).toBeLessThan(0);
  });
});