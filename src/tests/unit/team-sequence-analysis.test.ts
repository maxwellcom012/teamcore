import { describe, expect, it } from "vitest";

import {
  analyseTeamSequences,
  selectScopedMatchIds,
  type TeamSequenceMatchScopeRow,
} from "@/lib/team-sequence-analysis";
import type { MatchSequence } from "@/lib/sequences";

const MATCHES: TeamSequenceMatchScopeRow[] = [
  {
    id: "m1",
    season_id: "s1",
    competition_type: "league",
    venue_type: "home",
    kickoff_at: "2026-03-01T15:00:00Z",
    status: "completed",
  },
  {
    id: "m2",
    season_id: "s1",
    competition_type: "friendly",
    venue_type: "away",
    kickoff_at: "2026-04-10T15:00:00Z",
    status: "completed",
  },
  {
    id: "m3",
    season_id: "s2",
    competition_type: "league",
    venue_type: "home",
    kickoff_at: "2026-05-01T15:00:00Z",
    status: "scheduled",
  },
];

function seq(over: Partial<MatchSequence> & { sequence_id: string }): MatchSequence {
  const metrics: MatchSequence["metrics"] = {
    totalEvents: 4,
    onBallActions: 4,
    passes: 3,
    completedPasses: 3,
    unsuccessfulPasses: 0,
    undecidedPasses: 0,
    dribbles: 0,
    progressiveActions: 1,
    thirdsEntered: 1,
    finalThirdEntry: false,
    boxEntry: false,
    entryChannel: null,
    finalThirdChannel: null,
    maxAttackingProgress: 50,
    progressionDistance: 0,
    verticality: null,
    actionsToFinalThird: null,
    shots: 0,
    shotsOnTarget: 0,
    goals: 0,
    startThird: "defensive",
    endThird: "middle",
    startPoint: { x: 20, y: 50 },
    endPoint: { x: 50, y: 50 },
    missingSpatialData: false,
    durationSeconds: null,
    timingReliable: false,
    ...(over.metrics ?? {}),
  };
  return {
    sequence_id: over.sequence_id,
    match_id: over.match_id ?? "m1",
    period: "first_half",
    index: 1,
    start_event_id: "e1",
    end_event_id: "e4",
    start_time: { minute: 1, second: 0 },
    end_time: { minute: 1, second: 20 },
    start_reason: over.start_reason ?? "goal_kick",
    startKnown: over.startKnown ?? true,
    end_reason: over.end_reason ?? "turnover_lost",
    transition_status: "clean",
    event_ids: ["e1", "e2", "e3", "e4"],
    event_count: 4,
    players_involved: over.players_involved ?? ["p1", "p2"],
    sequence_type: over.sequence_type ?? "build_up",
    outcome: over.outcome ?? "turnover",
    metrics,
    video: {
      status: "unavailable",
      startMs: null,
      endMs: null,
      sourceIds: [],
      eventsWithTiming: 0,
      totalEvents: 4,
    },
    confidence: { level: "medium", reasons: [] },
    order: {
      confidence: "tag_order",
      totalEvents: 4,
      eventsWithVideo: 0,
      eventsWithClockMs: 0,
      eventsWithClock: 4,
      distinctTimeSlots: 2,
      largestSharedSlot: 2,
      videoTimingIncomplete: false,
      suspiciousTimingBoundary: false,
      warnings: [],
    },
    fast_attack: over.fast_attack ?? null,
  };
}

describe("team sequence scope", () => {
  it("keeps only played matches by default", () => {
    expect(selectScopedMatchIds(MATCHES)).toEqual(["m1", "m2"]);
  });

  it("filters by season, competition kind, venue and date range", () => {
    expect(selectScopedMatchIds(MATCHES, { seasonId: "s1" })).toEqual(["m1", "m2"]);
    expect(selectScopedMatchIds(MATCHES, { competitionTypes: ["league"] })).toEqual(["m1"]);
    expect(selectScopedMatchIds(MATCHES, { venue: "away" })).toEqual(["m2"]);
    expect(selectScopedMatchIds(MATCHES, { dateFrom: "2026-04-01" })).toEqual(["m2"]);
    expect(selectScopedMatchIds(MATCHES, { matchId: "m1" })).toEqual(["m1"]);
  });
});

describe("analyseTeamSequences", () => {
  const sequences = [
    seq({ sequence_id: "a" }),
    seq({
      sequence_id: "b",
      metrics: {
        finalThirdEntry: true,
        boxEntry: true,
        entryChannel: "left",
        shots: 1,
        shotsOnTarget: 1,
        goals: 0,
      } as MatchSequence["metrics"],
      outcome: "shot_on_target",
      end_reason: "shot",
      fast_attack: true,
    }),
    // Partial possession: real events, start never tagged.
    seq({ sequence_id: "c", startKnown: false, start_reason: "unknown" }),
    // Out of scope: unplayed match.
    seq({ sequence_id: "d", match_id: "m3" }),
  ];

  const a = analyseTeamSequences({ sequences, contexts: [], matches: MATCHES });

  it("drops sequences from matches that were never played", () => {
    expect(a.sequences.map((s) => s.sequence_id)).toEqual(["a", "b", "c"]);
  });

  it("counts partial possessions in totals but not in complete starts", () => {
    expect(a.aggregate.summary.total).toBe(3);
    expect(a.aggregate.summary.complete.total).toBe(2);
    expect(a.aggregate.summary.partial.total).toBe(1);
    expect(a.completeStartZones.defensive).toBe(2);
    expect(a.startZones.defensive).toBe(3);
  });

  it("reports start-zone rows with measurable rates only", () => {
    const def = a.startZoneRows.find((r) => r.zone === "defensive")!;
    expect(def.sequences).toBe(3);
    expect(def.shots).toBe(1);
    expect(def.shotRate.value).toBeCloseTo(1 / 3);
    const attacking = a.startZoneRows.find((r) => r.zone === "attacking")!;
    expect(attacking.shotRate.value).toBeNull();
  });

  it("derives build-up success and failure patterns", () => {
    expect(a.buildUp.measurable).toBe(3);
    expect(a.buildUp.successes).toBe(1);
    expect(a.buildUp.failures).toBe(2);
    expect(a.buildUp.failureReasons["turnover_lost"]).toBe(2);
    expect(a.buildUp.successOutcomes["shot_on_target"]).toBe(1);
  });

  it("reports entry channels without inventing coordinates", () => {
    expect(a.boxEntryChannels.left).toBe(1);
    expect(a.boxEntryChannels.central).toBe(0);
  });

  it("applies the shared engine filter", () => {
    const filtered = analyseTeamSequences({
      sequences,
      contexts: [],
      matches: MATCHES,
      filter: { withShot: true },
    });
    expect(filtered.sequences.map((s) => s.sequence_id)).toEqual(["b"]);
  });

  it("gates the fast-attack verdict behind timing reliability", () => {
    expect(a.fastAttacks.measurable).toBe(1);
    expect(a.fastAttacks.gated).toBe(a.aggregate.timing.fastAttack === "insufficient_data");
  });
});
