// Phase 8.5 — Team Attacking Analysis. Guards the semantics that matter:
// canonical shots, honest xG coverage, entries kept apart from chances, and
// no invented denominators.

import { describe, expect, it } from "vitest";
import {
  analyseAttackingSequences,
  analyseTeamAttacking,
  type AttackEvent,
} from "@/lib/team-attacking";
import type { MatchSequence } from "@/lib/sequences";

let seq = 0;
function ev(partial: Partial<AttackEvent>): AttackEvent {
  seq += 1;
  return {
    id: `e${seq}`,
    match_id: "m1",
    event_type: "pass",
    outcome: "successful",
    side: "own",
    player_id: "p1",
    x_start: 50,
    y_start: 50,
    x_end: null,
    y_end: null,
    ...partial,
  };
}

describe("analyseTeamAttacking", () => {
  it("counts a scored shot once and reports the goal", () => {
    const shot = ev({ event_type: "shot", outcome: "goal", x_start: 90, y_start: 50 });
    const goal = ev({
      event_type: "goal",
      outcome: "goal",
      x_start: 90,
      y_start: 50,
      parent_event_id: shot.id,
    });
    const a = analyseTeamAttacking([shot, goal], 1);
    expect(a.shots.attempts).toBe(1);
    expect(a.shots.goals).toBe(1);
    expect(a.shotConversion).toBe(100);
  });

  it("keeps shots without a location out of the maps but inside the volume", () => {
    const a = analyseTeamAttacking(
      [
        ev({ event_type: "shot", outcome: "on_target", x_start: 88, y_start: 44 }),
        ev({ event_type: "shot", outcome: "off_target", x_start: null, y_start: null }),
      ],
      1,
    );
    expect(a.shots.attempts).toBe(2);
    expect(a.shots.withLocation).toBe(1);
    expect(a.shotPoints).toHaveLength(1);
    expect(a.coverage.shotsWithoutLocation).toBe(1);
  });

  it("never invents a rate when there is no denominator", () => {
    const a = analyseTeamAttacking([], 0);
    expect(a.shotConversion).toBeNull();
    expect(a.onTargetShare).toBeNull();
    expect(a.xg.perShot).toBeNull();
    expect(a.xg.goalsMinusXg).toBeNull();
  });

  it("ignores opponent events entirely", () => {
    const a = analyseTeamAttacking(
      [ev({ event_type: "shot", outcome: "on_target", side: "opponent", x_start: 90, y_start: 50 })],
      1,
    );
    expect(a.shots.attempts).toBe(0);
  });

  it("only calls a carry progressive when both ends are tagged", () => {
    const a = analyseTeamAttacking(
      [
        ev({ event_type: "dribble", outcome: "successful", x_start: 40, x_end: 60, y_end: 50 }),
        ev({ event_type: "dribble", outcome: "successful", x_start: 40, x_end: null }),
        ev({ event_type: "dribble", outcome: "unsuccessful", x_start: 40, x_end: 70, y_end: 50 }),
      ],
      1,
    );
    expect(a.carries.totals.attempts).toBe(3);
    expect(a.carries.progressive).toBe(1);
    expect(a.carries.unmeasurable).toBe(1);
  });

  it("splits shots across zones and channels from the tagged start point", () => {
    const a = analyseTeamAttacking(
      [
        ev({ event_type: "shot", outcome: "on_target", x_start: 90, y_start: 10 }),
        ev({ event_type: "shot", outcome: "off_target", x_start: 90, y_start: 50 }),
      ],
      1,
    );
    expect(a.shotChannels.find((c) => c.channel === "left_wide")!.shots).toBe(1);
    expect(a.shotChannels.find((c) => c.channel === "centre")!.shots).toBe(1);
    expect(a.shotZones.reduce((s, z) => s + z.shots, 0)).toBe(2);
  });
});

function sequence(partial: {
  finalThirdEntry: boolean | null;
  boxEntry: boolean | null;
  shots: number;
  shotsOnTarget?: number;
  goals?: number;
  players?: string[];
}): MatchSequence {
  seq += 1;
  return {
    id: `s${seq}`,
    match_id: "m1",
    players_involved: partial.players ?? ["p1"],
    metrics: {
      finalThirdEntry: partial.finalThirdEntry,
      boxEntry: partial.boxEntry,
      shots: partial.shots,
      shotsOnTarget: partial.shotsOnTarget ?? 0,
      goals: partial.goals ?? 0,
    },
  } as unknown as MatchSequence;
}

describe("analyseAttackingSequences", () => {
  it("reports entries as progression and the shot that followed separately", () => {
    const r = analyseAttackingSequences([
      sequence({ finalThirdEntry: true, boxEntry: true, shots: 1, shotsOnTarget: 1, goals: 1 }),
      sequence({ finalThirdEntry: true, boxEntry: false, shots: 0 }),
      sequence({ finalThirdEntry: null, boxEntry: null, shots: 0 }),
    ]);
    expect(r.sequences).toBe(3);
    expect(r.measurableEntries).toBe(2);
    expect(r.finalThirdEntries).toBe(2);
    expect(r.shotsAfterFinalThirdEntry).toBe(1);
    expect(r.finalThirdToShot).toBe(50);
    expect(r.boxEntryToShot).toBe(100);
    expect(r.sequenceToGoal).toBe(Math.round((1 / 3) * 10000) / 100);
  });

  it("lists contributors only from sequences that produced a shot", () => {
    const r = analyseAttackingSequences([
      sequence({ finalThirdEntry: true, boxEntry: true, shots: 1, players: ["a", "b"] }),
      sequence({ finalThirdEntry: true, boxEntry: false, shots: 0, players: ["c"] }),
    ]);
    expect(r.contributors.map((c) => c.playerId).sort()).toEqual(["a", "b"]);
  });

  it("has no rate when nothing entered", () => {
    const r = analyseAttackingSequences([]);
    expect(r.finalThirdToShot).toBeNull();
    expect(r.sequenceToShot).toBeNull();
  });
});
