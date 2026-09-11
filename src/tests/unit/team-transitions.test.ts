import { describe, expect, it } from "vitest";

import {
  analyseTeamTransitions,
  type TransitionEvent,
} from "@/lib/team-transitions";
import type { MatchSequence } from "@/lib/sequences";

const ev = (p: Partial<TransitionEvent> & { id: string }): TransitionEvent => ({
  match_id: "m1",
  period: "first_half",
  minute: 1,
  second: 0,
  event_type: "pass",
  outcome: "successful",
  side: "own",
  player_id: "p1",
  ...p,
});

/** A sequence stub carrying only the fields this layer reads. */
const seq = (p: Partial<MatchSequence> & { sequence_id: string }): MatchSequence =>
  ({
    match_id: "m1",
    period: "first_half",
    index: 1,
    start_event_id: "s1",
    end_event_id: "e1",
    start_time: { minute: 1, second: 0 },
    end_time: { minute: 1, second: 20 },
    start_reason: "turnover_won",
    startKnown: true,
    end_reason: "shot",
    transition_status: "clean",
    event_ids: [],
    event_count: 0,
    players_involved: [],
    sequence_type: "regain_to_attack",
    outcome: "shot",
    metrics: {
      totalEvents: 0,
      onBallActions: 0,
      passes: 0,
      completedPasses: 0,
      unsuccessfulPasses: 0,
      undecidedPasses: 0,
      dribbles: 0,
      progressiveActions: 0,
      thirdsEntered: 0,
      finalThirdEntry: null,
      boxEntry: null,
      entryChannel: null,
      shots: 0,
      shotsOnTarget: 0,
      goals: 0,
      startThird: null,
      endThird: null,
      startPoint: null,
      endPoint: null,
      missingSpatialData: false,
      durationSeconds: null,
      timingReliable: false,
    },
    video: { status: "unavailable", startMs: null, endMs: null, sourceIds: [], eventsWithTiming: 0, totalEvents: 0 },
    confidence: { level: "medium", reasons: [] },
    order: { confidence: "medium", signal: "clock", reasons: [] },
    fast_attack: null,
    ...p,
  }) as unknown as MatchSequence;

describe("attacking transitions", () => {
  it("counts only possessions that begin with a tagged regain", () => {
    const a = analyseTeamTransitions(
      [
        seq({ sequence_id: "a", start_reason: "interception" }),
        seq({ sequence_id: "b", start_reason: "throw_in" }),
        seq({ sequence_id: "c", start_reason: "unknown", startKnown: false }),
      ],
      [],
      1,
    );
    expect(a.attacking.funnel.transitions).toBe(1);
    expect(a.coverage.unknownStarts).toBe(1);
    expect(a.attacking.bySource.find((r) => r.key === "interception")!.count).toBe(1);
  });

  it("reads the first own on-ball action after the regain and never invents one", () => {
    const events = [
      ev({ id: "s1", event_type: "turnover_won" }),
      ev({ id: "x1", event_type: "clearance" }),
      ev({ id: "x2", event_type: "pass", player_id: "p9" }),
    ];
    const a = analyseTeamTransitions(
      [
        seq({ sequence_id: "a", event_ids: ["s1", "x1", "x2"] }),
        seq({ sequence_id: "b", start_event_id: "s2", event_ids: [] }),
      ],
      events,
      1,
    );
    const rows = a.attacking.rows;
    expect(rows.find((r) => r.sequenceId === "a")!.firstAction).toBe("pass");
    expect(rows.find((r) => r.sequenceId === "a")!.firstActionPlayerId).toBe("p9");
    expect(rows.find((r) => r.sequenceId === "b")!.firstAction).toBeNull();
    expect(a.attacking.byFirstAction.find((r) => r.key === "not_tagged")!.count).toBe(1);
  });

  it("answers spatial questions only where coordinates exist", () => {
    const a = analyseTeamTransitions(
      [
        seq({
          sequence_id: "a",
          metrics: {
            ...seq({ sequence_id: "tmp" }).metrics,
            startPoint: { x: 20, y: 30 },
            endPoint: { x: 40, y: 90 },
            startThird: "middle",
            finalThirdEntry: true,
            boxEntry: true,
            shots: 1,
            shotsOnTarget: 1,
            goals: 1,
          },
        }),
        seq({ sequence_id: "b" }), // no coordinates at all
      ],
      [],
      1,
    );
    const f = a.attacking.funnel;
    expect(f.transitions).toBe(2);
    expect(f.spatiallyMeasurable).toBe(1);
    expect(f.reachedFinalThird).toBe(1);
    expect(f.toFinalThird).toBe(100);
    expect(f.toGoal).toBe(50);
    expect(a.coverage.withoutStartLocation).toBe(1);
    // Engine frame: x is width, so x=20 sits in the left channel.
    expect(a.attacking.rows[0]!.regainChannel).toBe("left");
  });

  it("never produces a duration-based fast-transition verdict", () => {
    const a = analyseTeamTransitions([seq({ sequence_id: "a" })], [], 1);
    expect(a.coverage.timingReliable).toBe(0);
    expect(a.coverage.timingUnreliable).toBe(1);
    expect(Object.keys(a.attacking)).not.toContain("fastTransitions");
  });
});

describe("defensive transitions", () => {
  it("marks a recovery only when a regain is tagged before we touch the ball again", () => {
    const events = [
      ev({ id: "loss", event_type: "turnover_lost", minute: 5, second: 0 }),
      ev({ id: "int", event_type: "interception", minute: 5, second: 6 }),
    ];
    const a = analyseTeamTransitions(
      [seq({ sequence_id: "a", end_event_id: "loss", end_reason: "turnover_lost" })],
      events,
      1,
    );
    expect(a.defensive.total).toBe(1);
    expect(a.defensive.recovered).toBe(1);
    expect(a.defensive.rows[0]!.outcome).toBe("ball_recovered");
    expect(a.defensive.recoveryRate).toBe(100);
  });

  it("counts only tagged defensive work after the loss", () => {
    const events = [
      ev({ id: "loss", event_type: "turnover_lost", minute: 5, second: 0 }),
      ev({ id: "cl", event_type: "clearance", minute: 5, second: 4 }),
      ev({ id: "own", event_type: "pass", minute: 5, second: 9 }),
    ];
    const a = analyseTeamTransitions(
      [seq({ sequence_id: "a", end_event_id: "loss", end_reason: "turnover_lost" })],
      events,
      1,
    );
    expect(a.defensive.rows[0]!.defensiveActions).toBe(1);
    expect(a.defensive.rows[0]!.recovered).toBe(false);
    expect(a.defensive.rows[0]!.outcome).toBe("defensive_action_only");
  });

  it("links a conceded goal only through the tagged order, and reports it", () => {
    const events = [
      ev({ id: "loss", event_type: "turnover_lost", minute: 5, second: 0 }),
      ev({ id: "gc", event_type: "conceded_goal", side: "opponent", minute: 5, second: 8 }),
    ];
    const a = analyseTeamTransitions(
      [seq({ sequence_id: "a", end_event_id: "loss", end_reason: "turnover_lost" })],
      events,
      1,
    );
    expect(a.defensive.conceded).toBe(1);
    expect(a.defensive.rows[0]!.outcome).toBe("goal_conceded");
    expect(a.coverage.concededGoals).toBe(1);
    expect(a.coverage.concededLinkedToLoss).toBe(1);
  });

  it("never carries the window across a period boundary", () => {
    const events = [
      ev({ id: "loss", event_type: "turnover_lost", minute: 45, second: 0 }),
      ev({
        id: "int",
        event_type: "interception",
        period: "second_half",
        minute: 46,
        second: 0,
      }),
    ];
    const a = analyseTeamTransitions(
      [seq({ sequence_id: "a", end_event_id: "loss", end_reason: "turnover_lost" })],
      events,
      1,
    );
    expect(a.defensive.rows[0]!.recovered).toBe(false);
    expect(a.defensive.rows[0]!.outcome).toBe("not_tagged");
  });

  it("reports a per-match trend for both sides of the transition", () => {
    const events = [
      ev({ id: "loss", event_type: "turnover_lost", minute: 5, second: 0 }),
      ev({ id: "int", event_type: "interception", minute: 5, second: 5 }),
    ];
    const a = analyseTeamTransitions(
      [
        seq({ sequence_id: "a" }),
        seq({ sequence_id: "b", end_event_id: "loss", end_reason: "turnover_lost" }),
      ],
      events,
      1,
    );
    const row = a.trends.find((t) => t.matchId === "m1")!;
    expect(row.attackingTransitions).toBe(2);
    expect(row.defensiveTransitions).toBe(1);
    expect(row.recovered).toBe(1);
  });
});
