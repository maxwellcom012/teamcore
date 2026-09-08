// Phase 7.9 — aggregation accuracy, reliability states, historical compatibility.

import { describe, expect, it } from "vitest";

import {
  aggregateSequences,
  measure,
  reconstructSequences,
  type MatchSequence,
  type SequenceInputEvent,
  type SequenceMatchContext,
} from "@/lib/sequences";
import { aggregateTeamSequences } from "@/lib/team-sequences";

function seq(patch: Record<string, unknown> = {}): MatchSequence {
  const metrics = {
    totalEvents: 4,
    onBallActions: 4,
    passes: 3,
    completedPasses: 3,
    unsuccessfulPasses: 0,
    undecidedPasses: 0,
    dribbles: 0,
    progressiveActions: 1,
    thirdsEntered: 2,
    finalThirdEntry: true,
    boxEntry: false,
    entryChannel: "central",
    shots: 0,
    shotsOnTarget: 0,
    goals: 0,
    startThird: "defensive",
    endThird: "attacking",
    startPoint: { x: 20, y: 50 },
    endPoint: { x: 80, y: 55 },
    missingSpatialData: false,
    durationSeconds: null,
    timingReliable: false,
    ...((patch.metrics as Record<string, unknown>) ?? {}),
  };
  const base = {
    sequence_id: `s${Math.random().toString(36).slice(2, 8)}`,
    match_id: "m1",
    period: "first_half",
    index: 1,
    start_event_id: "e1",
    end_event_id: "e4",
    start_time: { minute: 5, second: 0 },
    end_time: { minute: 5, second: 25 },
    start_reason: "goal_kick",
    startKnown: true,
    end_reason: "turnover_lost",
    transition_status: "clean",
    event_ids: ["e1", "e2", "e3", "e4"],
    event_count: 4,
    players_involved: ["p1", "p2", "p3"],
    sequence_type: "build_up",
    outcome: "final_third_entry",
    video: {
      status: "unavailable",
      startMs: null,
      endMs: null,
      sourceIds: [],
      eventsWithTiming: 0,
      totalEvents: 4,
    },
    confidence: { level: "high", reasons: [] },
    order: { confidence: "clock_coarse", warnings: [], signals: {} },
    fast_attack: null,
  };
  const { metrics: _ignored, ...rest } = patch;
  return { ...base, ...rest, metrics } as unknown as MatchSequence;
}

const ctx = (id: string, patch: Partial<SequenceMatchContext> = {}): SequenceMatchContext => ({
  matchId: id,
  label: `vs ${id}`,
  competition: "League",
  venue: "home",
  kickoffAt: "2026-01-01T12:00:00Z",
  ...patch,
});

describe("measure() reliability states", () => {
  it("reports insufficient data with no measurable sample", () => {
    expect(measure(0, 0)).toMatchObject({ value: null, reliability: "insufficient_data" });
  });

  it("reports insufficient data for a tiny sample, never a headline rate", () => {
    const m = measure(2, 2);
    expect(m.value).toBe(1);
    expect(m.reliability).toBe("insufficient_data");
  });

  it("reports partial when most of the population could not be measured", () => {
    expect(measure(5, 10, 100).reliability).toBe("partial");
  });

  it("reports reliable with a large, well-covered sample", () => {
    expect(measure(30, 100, 100).reliability).toBe("reliable");
  });
});

describe("aggregateSequences — volume and grouping", () => {
  const sequences = [
    seq({ match_id: "m1" }),
    seq({ match_id: "m1", sequence_type: "direct_attack", metrics: { shots: 1 }, outcome: "shot" }),
    seq({
      match_id: "m2",
      sequence_type: "transition_to_attack",
      metrics: { shots: 1, shotsOnTarget: 1, goals: 1, boxEntry: true },
      outcome: "goal",
    }),
    seq({ match_id: "m2", startKnown: false, start_reason: "unknown", sequence_type: "unclassified" }),
    seq({ match_id: "m2", sequence_type: "restart_build_up", start_reason: "throw_in" }),
  ];
  const agg = aggregateSequences(sequences, [ctx("m1"), ctx("m2", { venue: "away" })]);

  it("counts volume, partial possessions and per-match averages", () => {
    expect(agg.volume.totalSequences).toBe(5);
    expect(agg.volume.completeSequences).toBe(4);
    expect(agg.volume.partialSequences).toBe(1);
    expect(agg.volume.matches).toBe(2);
    expect(agg.volume.sequencesPerMatch.value).toBe(2.5);
    expect(agg.volume.avgEventsPerSequence.value).toBe(4);
    expect(agg.volume.avgPassesPerSequence.value).toBe(3);
  });

  it("keeps build-up as its own group with zones and entry rates", () => {
    expect(agg.buildUp.sequences).toBe(1);
    expect(agg.buildUp.startZones.defensive).toBe(1);
    expect(agg.buildUp.endZones.attacking).toBe(1);
    expect(agg.buildUp.finalThirdEntryRate.value).toBe(1);
    expect(agg.buildUp.shotRate.value).toBe(0);
    expect(agg.buildUp.goalRate.value).toBe(0);
  });

  it("splits attack development by engine type, never by guesswork", () => {
    expect(agg.attack.directAttacks).toBe(1);
    expect(agg.attack.transitionAttacks).toBe(1);
    expect(agg.attack.restartAttacks).toBe(1);
    expect(agg.attack.sequenceToShotRate.count).toBe(2);
    expect(agg.attack.sequenceToGoalRate.count).toBe(1);
  });

  it("counts progression, entries and channels", () => {
    expect(agg.progression.finalThirdEntries.count).toBe(5);
    expect(agg.progression.boxEntries.count).toBe(1);
    expect(agg.progression.progressiveSequences.count).toBe(5);
    expect(agg.progression.middleThirdProgression.count).toBe(5);
    expect(agg.progression.finalThirdChannels.central).toBe(5);
    expect(agg.progression.boxEntryChannels.central).toBe(1);
  });

  it("always exposes every outcome key, plus roll-ups", () => {
    expect(agg.outcomes.offside).toBe(0);
    expect(agg.outcomes.goal).toBe(1);
    expect(agg.outcomes.final_third_entry).toBe(3);
    expect(agg.outcomeGroups.shotsAny).toBe(2);
    expect(agg.outcomeGroups.retainedOrStopped).toBe(0);
  });

  it("only counts start reasons for complete possessions", () => {
    expect(agg.byStartReason.goal_kick).toBe(3);
    expect(agg.byStartReason.throw_in).toBe(1);
    expect(agg.byStartReason.unknown).toBeUndefined();
  });

  it("collects spatial trends without inventing coordinates", () => {
    expect(agg.spatial.startPoints).toHaveLength(5);
    expect(agg.spatial.endPoints).toHaveLength(5);
    expect(agg.spatial.buildUpPaths).toHaveLength(1);
    expect(agg.spatial.transitionStartPoints).toHaveLength(1);
    const withGap = aggregateSequences([seq({ metrics: { startPoint: null, missingSpatialData: true } })]);
    expect(withGap.spatial.startPoints).toHaveLength(0);
    expect(withGap.spatial.sequencesMissingSpatialData).toBe(1);
  });

  it("builds match, venue and competition trend slices", () => {
    expect(agg.trends.perMatch).toHaveLength(2);
    expect(agg.trends.season.sequences).toBe(5);
    expect(agg.trends.byVenue.map((v) => v.key).sort()).toEqual(["away", "home"]);
    expect(agg.trends.byCompetition[0]!.label).toBe("League");
  });

  it("offers a recent slice only when more matches than the window exist", () => {
    expect(agg.trends.recent).toBeNull();
    const many = aggregateSequences(
      ["a", "b", "c", "d", "e", "f"].map((m) => seq({ match_id: m })),
      ["a", "b", "c", "d", "e", "f"].map((m, i) =>
        ctx(m, { kickoffAt: `2026-01-0${i + 1}T12:00:00Z` }),
      ),
      { recentWindow: 3 },
    );
    expect(many.trends.recent?.matches).toBe(3);
    expect(many.trends.recent?.sequences).toBe(3);
  });

  it("labels missing venue and competition honestly", () => {
    const unknown = aggregateSequences([seq()], [ctx("m1", { venue: "unknown", competition: null })]);
    expect(unknown.trends.byVenue[0]!.label).toBe("Venue not recorded");
    expect(unknown.trends.byCompetition[0]!.label).toBe("Competition not recorded");
  });
});

describe("timing honesty", () => {
  it("keeps tempo, duration, fast attack and time-to-shot unavailable on poor timing", () => {
    const agg = aggregateSequences([seq(), seq(), seq()]);
    expect(agg.timing.sequencesWithReliableTiming).toBe(0);
    expect(agg.timing.tempo).toBe("insufficient_data");
    expect(agg.timing.duration).toBe("insufficient_data");
    expect(agg.timing.fastAttack).toBe("insufficient_data");
    expect(agg.timing.timeToShot).toBe("insufficient_data");
    expect(agg.timing.note).toContain("unavailable");
  });

  it("never promotes timing metrics above 'estimate' even with full coverage", () => {
    const good = Array.from({ length: 20 }, () =>
      seq({ metrics: { timingReliable: true, durationSeconds: 30 } }),
    );
    const agg = aggregateSequences(good);
    expect(agg.timing.coverage.value).toBe(1);
    expect(agg.timing.tempo).toBe("partial");
  });
});

describe("historical compatibility — read-time reconstruction", () => {
  const events: SequenceInputEvent[] = [
    // Historical rows: coarse minute/second only, no clock_ms, no video timing.
    { id: "e1", match_id: "m9", period: "first_half", minute: 3, second: 0, event_type: "goal_kick", side: "own", player_id: "p1", x_start: 5, y_start: 50, x_end: 30, y_end: 50 },
    { id: "e2", match_id: "m9", period: "first_half", minute: 3, second: 0, event_type: "pass", outcome: "complete", side: "own", player_id: "p2", x_start: 30, y_start: 50, x_end: 70, y_end: 40 },
    { id: "e3", match_id: "m9", period: "first_half", minute: 3, second: 0, event_type: "shot", outcome: "goal", side: "own", player_id: "p3", x_start: 88, y_start: 45 },
  ];

  it("aggregates historical events without touching or rewriting them", () => {
    const frozen = JSON.stringify(events);
    const { sequences } = reconstructSequences({
      events,
      orientation: {
        firstHalf: "btt",
        secondHalf: "ttb",
        extraTimeFirst: "btt",
        extraTimeSecond: "ttb",
      },
    });
    const agg = aggregateSequences(sequences, [ctx("m9")]);
    expect(JSON.stringify(events)).toBe(frozen);
    expect(agg.volume.totalSequences).toBe(sequences.length);
    expect(agg.outcomeGroups.goals).toBe(1);
    // A scored shot stays ONE attempt — no shot/goal double counting.
    expect(agg.attack.sequenceToShotRate.count).toBe(1);
    expect(agg.timing.tempo).toBe("insufficient_data");
  });
});

describe("Team Profile adapter reads the shared aggregate", () => {
  it("returns matching totals and exposes the full aggregate", () => {
    const sequences = [seq(), seq({ metrics: { goals: 1, shots: 1 }, outcome: "goal" })];
    const labels = new Map([["m1", { label: "vs Rivals", competition: "League" }]]);
    const team = aggregateTeamSequences(sequences, labels);
    expect(team.summary.total).toBe(2);
    expect(team.matchesWithSequences).toBe(1);
    expect(team.shooting.goals).toBe(1);
    expect(team.shooting.shotRate).toBe(0.5);
    expect(team.full.volume.totalSequences).toBe(2);
    expect(team.full.buildUp.sequences).toBe(2);
  });
});
