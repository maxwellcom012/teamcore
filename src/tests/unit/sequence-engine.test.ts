import { describe, expect, it } from "vitest";

import {
  filterSequences,
  reconstructSequences,
  summarizeSequences,
  type SequenceInputEvent,
} from "@/lib/sequences";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";

const ORIENTATION: PeriodOrientationConfig = { firstHalf: "btt", secondHalf: "ttb" };

let seq = 0;
function ev(p: Partial<SequenceInputEvent> = {}): SequenceInputEvent {
  seq += 1;
  return {
    id: p.id ?? `e${seq}`,
    match_id: "m1",
    period: "first_half",
    minute: 10,
    second: seq,
    event_type: "pass",
    outcome: "successful",
    player_id: "p1",
    side: "own",
    x_start: 30,
    y_start: 50,
    x_end: 45,
    y_end: 50,
    ...p,
  };
}

function run(events: SequenceInputEvent[]) {
  return reconstructSequences({ events, orientation: ORIENTATION });
}

describe("sequence reconstruction — starts", () => {
  it("builds a normal build-up from a regain in our defensive third", () => {
    const { sequences } = run([
      ev({ id: "s", event_type: "turnover_won", outcome: "neutral", x_start: 20, y_start: 50 }),
      ev({ x_start: 25, x_end: 45 }),
      ev({ x_start: 45, x_end: 70 }),
      ev({ id: "t", event_type: "turnover_lost", outcome: "neutral" }),
    ]);
    expect(sequences).toHaveLength(1);
    const s = sequences[0]!;
    expect(s.start_reason).toBe("turnover_won");
    expect(s.end_reason).toBe("turnover_lost");
    expect(s.event_count).toBe(4);
    expect(s.metrics.passes).toBe(2);
    expect(s.metrics.completedPasses).toBe(2);
    expect(s.players_involved).toEqual(["p1"]);
  });

  it("starts from a goal kick, a throw-in, an interception and a won tackle", () => {
    for (const start of [
      ev({ event_type: "goal_kick", outcome: "neutral" }),
      ev({ event_type: "throw_in", outcome: "neutral" }),
      ev({ event_type: "interception", outcome: "neutral" }),
      ev({ event_type: "tackle", outcome: "successful" }),
    ]) {
      const { sequences } = run([start, ev(), ev({ event_type: "turnover_lost", outcome: "neutral" })]);
      expect(sequences).toHaveLength(1);
      expect(sequences[0]!.event_count).toBe(3);
    }
  });

  it("only lets a save start possession when an own action follows it", () => {
    const followed = run([
      ev({ event_type: "save", outcome: "successful" }),
      ev(),
      ev({ event_type: "turnover_lost", outcome: "neutral" }),
    ]);
    expect(followed.sequences).toHaveLength(1);
    expect(followed.sequences[0]!.start_reason).toBe("save");

    const alone = run([
      ev({ id: "save1", event_type: "save", outcome: "successful" }),
      ev({ event_type: "clearance", outcome: "neutral" }),
    ]);
    expect(alone.sequences).toHaveLength(0);
    expect(alone.ignoredEventIds).toContain("save1");
  });

  it("never changes possession from a duel, a clearance or a block", () => {
    const { sequences } = run([
      ev({ event_type: "interception", outcome: "neutral" }),
      ev({ event_type: "duel", outcome: "successful" }),
      ev({ event_type: "clearance", outcome: "neutral" }),
      ev({ event_type: "block", outcome: "neutral" }),
      ev({ event_type: "aerial_duel", outcome: "unsuccessful" }),
      ev({ event_type: "turnover_lost", outcome: "neutral" }),
    ]);
    expect(sequences).toHaveLength(1);
    expect(sequences[0]!.event_count).toBe(6);
  });
});

describe("sequence reconstruction — terminations", () => {
  const cases: Array<[Partial<SequenceInputEvent>, string]> = [
    [{ event_type: "pass", outcome: "unsuccessful" }, "unsuccessful_action"],
    [{ event_type: "turnover_lost", outcome: "neutral" }, "turnover_lost"],
    [{ event_type: "offside", outcome: "neutral" }, "offside"],
    [{ event_type: "foul_committed", outcome: "neutral" }, "foul_committed"],
    [{ event_type: "corner_conceded", outcome: "neutral" }, "corner_conceded"],
    [{ event_type: "shot", outcome: "on_target" }, "shot"],
    [{ event_type: "shot", outcome: "goal" }, "goal"],
    // A converted penalty IS a goal, so the sequence ends for that reason.
    [{ event_type: "penalty", outcome: "successful" }, "goal"],
    [{ event_type: "penalty", outcome: "unsuccessful" }, "penalty"],
  ];

  it.each(cases)("ends on %o", (last, expected) => {
    const { sequences } = run([ev({ event_type: "interception", outcome: "neutral" }), ev(last)]);
    expect(sequences).toHaveLength(1);
    expect(sequences[0]!.end_reason).toBe(expected);
  });

  it("closes at the period boundary and never crosses half-time", () => {
    const { sequences } = run([
      ev({ event_type: "goal_kick", outcome: "neutral", period: "first_half" }),
      ev({ period: "first_half" }),
      ev({ event_type: "goal_kick", outcome: "neutral", period: "second_half" }),
      ev({ period: "second_half" }),
    ]);
    expect(sequences).toHaveLength(2);
    expect(sequences[0]!.end_reason).toBe("period_end");
    expect(sequences[0]!.period).toBe("first_half");
    expect(sequences[1]!.period).toBe("second_half");
    for (const s of sequences) {
      expect(new Set(s.event_ids.map((id) => id))).toHaveProperty("size", s.event_count);
    }
  });
});

describe("restart handling", () => {
  it("treats a restart with no tagged loss as restart_by_us, not a turnover", () => {
    const { sequences } = run([
      ev({ event_type: "goal_kick", outcome: "neutral" }),
      ev(),
      ev({ event_type: "throw_in", outcome: "neutral" }),
      ev(),
      ev({ event_type: "turnover_lost", outcome: "neutral" }),
    ]);
    expect(sequences).toHaveLength(2);
    expect(sequences[0]!.end_reason).toBe("restart_by_us");
    expect(sequences[0]!.transition_status).toBe("ambiguous");
    expect(sequences[0]!.outcome).not.toBe("turnover");
    expect(sequences[1]!.end_reason).toBe("turnover_lost");
  });

  it("marks an untagged regain boundary as an ambiguous transition", () => {
    const { sequences } = run([
      ev({ event_type: "goal_kick", outcome: "neutral" }),
      ev(),
      ev({ event_type: "interception", outcome: "neutral" }),
    ]);
    expect(sequences[0]!.end_reason).toBe("ambiguous_transition");
    expect(sequences[0]!.transition_status).toBe("ambiguous");
  });

  it("opens an unknown-start sequence when play was already running", () => {
    const { sequences } = run([ev(), ev({ event_type: "turnover_lost", outcome: "neutral" })]);
    expect(sequences[0]!.start_reason).toBe("unknown");
    expect(sequences[0]!.confidence.level).not.toBe("high");
  });
});

describe("sequence metrics and outcomes", () => {
  it("never double counts a shot and its paired goal row", () => {
    const { sequences } = run([
      ev({ event_type: "interception", outcome: "neutral" }),
      ev({ id: "sh", event_type: "shot", outcome: "goal", x_start: 90, y_start: 50, minute: 10, second: 30 }),
      ev({ id: "gl", event_type: "goal", outcome: "neutral", x_start: 90, y_start: 50, minute: 10, second: 33 }),
    ]);
    const m = sequences[0]!.metrics;
    expect(m.shots).toBe(1);
    expect(m.shotsOnTarget).toBe(1);
    expect(m.goals).toBe(1);
    expect(sequences[0]!.outcome).toBe("goal");
  });

  it("reports a single-event sequence and a no-pass sequence honestly", () => {
    const single = run([ev({ event_type: "shot", outcome: "off_target", x_start: 85, y_start: 50 })]);
    expect(single.sequences).toHaveLength(1);
    expect(single.sequences[0]!.metrics.passes).toBe(0);
    expect(single.sequences[0]!.metrics.timingReliable).toBe(false);
    expect(single.sequences[0]!.metrics.durationSeconds).toBeNull();
    expect(single.sequences[0]!.fast_attack).toBeNull();
  });

  it("flags missing coordinates instead of estimating them", () => {
    const { sequences } = run([
      ev({ event_type: "throw_in", outcome: "neutral", x_start: null, y_start: null, x_end: null, y_end: null }),
      ev({ x_start: null, y_start: null, x_end: null, y_end: null }),
      ev({ event_type: "turnover_lost", outcome: "neutral", x_start: null, y_start: null, x_end: null, y_end: null }),
    ]);
    const m = sequences[0]!.metrics;
    expect(m.missingSpatialData).toBe(true);
    expect(m.startPoint).toBeNull();
    expect(m.finalThirdEntry).toBeNull();
    expect(m.boxEntry).toBeNull();
    expect(m.thirdsEntered).toBeNull();
  });

  it("classifies a final-third attack and a regain transition", () => {
    const finalThird = run([
      ev({ event_type: "foul_won", outcome: "neutral", x_start: 80, y_start: 50, x_end: 85, y_end: 50 }),
      ev({ x_start: 85, x_end: 95, y_start: 50, y_end: 50 }),
      ev({ event_type: "turnover_lost", outcome: "neutral", x_start: 95, y_start: 50 }),
    ]);
    expect(finalThird.sequences[0]!.sequence_type).toBe("final_third_attack");

    const transition = run([
      ev({ event_type: "turnover_won", outcome: "neutral", x_start: 20, y_start: 50, x_end: 20, y_end: 50 }),
      ev({ x_start: 25, x_end: 55, y_start: 50, y_end: 50 }),
      ev({ event_type: "turnover_lost", outcome: "neutral", x_start: 55, y_start: 50 }),
    ]);
    expect(["transition_to_attack", "direct_attack", "regain_to_attack", "build_up"]).toContain(
      transition.sequences[0]!.sequence_type,
    );
  });

  it("leaves unmatched sequences unclassified instead of inventing a type", () => {
    const { sequences } = run([
      ev({ event_type: "throw_in", outcome: "neutral", x_start: null, y_start: null, x_end: null, y_end: null }),
      ev({ event_type: "turnover_lost", outcome: "neutral", x_start: null, y_start: null }),
    ]);
    expect(sequences[0]!.sequence_type).toBe("unclassified");
  });
});

describe("video, ordering, duplicates and filters", () => {
  it("builds the video window from stored timestamps only", () => {
    const complete = run([
      ev({ event_type: "throw_in", outcome: "neutral", video_start_ms: 5000, video_end_ms: 6000, video_source_id: "v1" }),
      ev({ video_start_ms: 7000, video_end_ms: 9000, video_source_id: "v1" }),
      ev({ event_type: "turnover_lost", outcome: "neutral", video_start_ms: 9500, video_end_ms: 10000, video_source_id: "v1" }),
    ]);
    const v = complete.sequences[0]!.video;
    expect(v.status).toBe("available");
    expect(v.startMs).toBe(5000);
    expect(v.endMs).toBe(10000);

    const partial = run([
      ev({ event_type: "throw_in", outcome: "neutral", video_start_ms: 5000 }),
      ev(),
      ev({ event_type: "turnover_lost", outcome: "neutral" }),
    ]);
    expect(partial.sequences[0]!.video.status).toBe("incomplete");

    const none = run([
      ev({ event_type: "throw_in", outcome: "neutral" }),
      ev({ event_type: "turnover_lost", outcome: "neutral" }),
    ]);
    expect(none.sequences[0]!.video.status).toBe("unavailable");
    expect(none.sequences[0]!.video.startMs).toBeNull();
  });

  it("orders events deterministically and ignores duplicate rows", () => {
    const a = ev({ id: "a", event_type: "goal_kick", outcome: "neutral", minute: 1, second: 0 });
    const b = ev({ id: "b", minute: 1, second: 10 });
    const c = ev({ id: "c", event_type: "turnover_lost", outcome: "neutral", minute: 2, second: 0 });
    const first = run([c, b, a, { ...b }]);
    expect(first.sequences[0]!.event_ids).toEqual(["a", "b", "c"]);
    expect(first.sequences[0]!.event_count).toBe(3);
  });

  it("filters and summarizes with the shared model", () => {
    const { sequences } = run([
      ev({ event_type: "interception", outcome: "neutral", x_start: 20, y_start: 50 }),
      ev({ event_type: "shot", outcome: "goal", x_start: 90, y_start: 50 }),
      ev({ event_type: "goal_kick", outcome: "neutral" }),
      ev({ event_type: "turnover_lost", outcome: "neutral" }),
    ]);
    expect(sequences).toHaveLength(2);
    expect(filterSequences(sequences, { withGoal: true })).toHaveLength(1);
    expect(filterSequences(sequences, { regainOnly: true })).toHaveLength(1);
    expect(filterSequences(sequences, { restartOnly: true })).toHaveLength(1);
    expect(filterSequences(sequences, { playerIds: ["p1"] })).toHaveLength(2);
    expect(filterSequences(sequences, { playerIds: ["nobody"] })).toHaveLength(0);
    expect(filterSequences(sequences, { videoAvailable: true })).toHaveLength(0);
    const summary = summarizeSequences(sequences);
    expect(summary.total).toBe(2);
    expect(Object.values(summary.byOutcome).reduce((x, y) => x + y, 0)).toBe(2);
    expect(summary.complete.total + summary.partial.total).toBe(summary.total);
  });

  it("keeps unknown-start sequences but reports them as partial possessions", () => {
    const { sequences } = run([
      ev({ event_type: "pass", outcome: "successful", x_start: 30, y_start: 50 }),
      ev({ event_type: "pass", outcome: "successful", x_start: 55, y_start: 50 }),
      ev({ event_type: "turnover_lost", outcome: "neutral" }),
      ev({ event_type: "interception", outcome: "neutral", x_start: 25, y_start: 50 }),
      ev({ event_type: "shot", outcome: "goal", x_start: 90, y_start: 50 }),
    ]);

    const partials = sequences.filter((s) => !s.startKnown);
    const knowns = sequences.filter((s) => s.startKnown);
    expect(partials.length).toBeGreaterThan(0);
    expect(knowns.length).toBeGreaterThan(0);
    // Never dropped, and never re-classified into a start-based reason.
    for (const s of partials) {
      expect(s.start_reason).toBe("unknown");
      expect(s.event_ids.length).toBeGreaterThan(0);
    }

    const summary = summarizeSequences(sequences);
    expect(summary.total).toBe(sequences.length);
    expect(summary.complete.total).toBe(knowns.length);
    expect(summary.partial.total).toBe(partials.length);
    // Start-based comparisons read `complete` only: no partial type leaks in.
    const completeTypeTotal = Object.values(summary.complete.byType).reduce((x, y) => x + y, 0);
    expect(completeTypeTotal).toBe(knowns.length);
  });
});
