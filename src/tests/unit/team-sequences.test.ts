import { describe, expect, it } from "vitest";

import {
  reconstructSequences,
  type SequenceInputEvent,
} from "@/lib/sequences";
import { aggregateTeamSequences } from "@/lib/team-sequences";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";

const ORIENTATION: PeriodOrientationConfig = { firstHalf: "btt", secondHalf: "ttb" };

let n = 0;
function ev(p: Partial<SequenceInputEvent> = {}): SequenceInputEvent {
  n += 1;
  return {
    id: p.id ?? `e${n}`,
    match_id: "m1",
    period: "first_half",
    minute: 10,
    second: n,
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

const LABELS = new Map<string, { label: string; competition: string | null }>([
  ["m1", { label: "vs Alpha", competition: "League" }],
  ["m2", { label: "vs Beta", competition: null }],
]);

function sequencesFor(events: SequenceInputEvent[]) {
  return reconstructSequences({ events, orientation: ORIENTATION }).sequences;
}

describe("team sequence aggregation", () => {
  it("splits complete and partial possessions across matches", () => {
    const events = [
      // m1: a sequence with a tagged start and a tagged loss.
      ev({ id: "a1", event_type: "turnover_won", outcome: "neutral", player_id: "p1" }),
      ev({ id: "a2", player_id: "p2" }),
      ev({ id: "a3", event_type: "turnover_lost", outcome: "neutral", player_id: "p2" }),
      // m1: play already running — partial possession.
      ev({ id: "a4", player_id: "p3" }),
      ev({ id: "a5", event_type: "turnover_lost", outcome: "neutral", player_id: "p3" }),
      // m2: another complete sequence.
      ev({
        id: "b1",
        match_id: "m2",
        event_type: "interception",
        outcome: "neutral",
        player_id: "p4",
      }),
      ev({ id: "b2", match_id: "m2", player_id: "p5" }),
      ev({
        id: "b3",
        match_id: "m2",
        event_type: "turnover_lost",
        outcome: "neutral",
        player_id: "p5",
      }),
    ];
    const agg = aggregateTeamSequences(sequencesFor(events), LABELS);

    expect(agg.summary.total).toBe(3);
    expect(agg.summary.complete.total).toBe(2);
    expect(agg.summary.partial.total).toBe(1);
    expect(agg.matchesWithSequences).toBe(2);
    expect(agg.perMatch.map((m) => m.matchId).sort()).toEqual(["m1", "m2"]);
    expect(agg.perMatch.find((m) => m.matchId === "m1")?.partial).toBe(1);
    expect(agg.perMatch.find((m) => m.matchId === "m2")?.label).toBe("vs Beta");
  });

  it("counts start reasons over complete sequences only", () => {
    const events = [
      ev({ id: "a1", event_type: "turnover_won", outcome: "neutral" }),
      ev({ id: "a2", event_type: "turnover_lost", outcome: "neutral" }),
      // Partial possession: no tagged start, so it must not enter the mix.
      ev({ id: "a3", player_id: "p9" }),
      ev({ id: "a4", event_type: "turnover_lost", outcome: "neutral", player_id: "p9" }),
    ];
    const agg = aggregateTeamSequences(sequencesFor(events), LABELS);

    expect(agg.byStartReason.turnover_won).toBe(1);
    expect(agg.byStartReason.unknown).toBeUndefined();
    expect(agg.summary.partial.total).toBe(1);
  });

  it("names the players who start and finish complete sequences", () => {
    const events = [
      ev({ id: "a1", event_type: "turnover_won", outcome: "neutral", player_id: "starter" }),
      ev({ id: "a2", player_id: "middle" }),
      ev({ id: "a3", event_type: "turnover_lost", outcome: "neutral", player_id: "finisher" }),
    ];
    const agg = aggregateTeamSequences(sequencesFor(events), LABELS);

    expect(agg.topStarters[0]).toMatchObject({ playerId: "starter", count: 1 });
    expect(agg.topFinishers[0]).toMatchObject({ playerId: "finisher", count: 1 });
  });

  it("reports unavailable rates as null, never as zero", () => {
    const events = [
      ev({ id: "a1", event_type: "turnover_won", outcome: "neutral" }),
      ev({ id: "a2", event_type: "turnover_lost", outcome: "neutral" }),
    ];
    const agg = aggregateTeamSequences(sequencesFor(events), LABELS);

    expect(agg.shooting.shots).toBe(0);
    expect(agg.shooting.goalPerShotRate).toBeNull();
    expect(agg.shooting.shotRate).not.toBeNull();
  });

  it("reports timing coverage as complete + withheld, never inflated", () => {
    const events = [
      ev({ id: "a1", event_type: "turnover_won", outcome: "neutral" }),
      ev({ id: "a2", event_type: "turnover_lost", outcome: "neutral" }),
    ];
    const agg = aggregateTeamSequences(sequencesFor(events), LABELS);

    expect(agg.withReliableTiming + agg.withheldTiming).toBe(agg.summary.total);
    expect(agg.withReliableTiming).toBe(agg.summary.withReliableTiming);
  });
});
