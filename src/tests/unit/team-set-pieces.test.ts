import { describe, expect, it } from "vitest";

import {
  analyseTeamGoalkeeping,
  analyseTeamSetPieces,
  type SetPieceEvent,
} from "@/lib/team-set-pieces";

let seq = 0;
function ev(p: Partial<SetPieceEvent>): SetPieceEvent {
  seq += 1;
  return {
    id: `e${seq}`,
    match_id: "m1",
    event_type: "pass",
    outcome: "successful",
    side: "own",
    ...p,
  } as SetPieceEvent;
}

const family = (a: ReturnType<typeof analyseTeamSetPieces>, key: string) =>
  a.families.find((f) => f.key === key)!;

describe("team set pieces — families", () => {
  it("counts Mombasa's 70:02 penalty award once, independently of the 71:00 conceded goal", () => {
    const a = analyseTeamSetPieces([
      ...Array.from({ length: 9 }, () => ev({ event_type: "corner_conceded" })),
      ...Array.from({ length: 7 }, () => ev({ event_type: "foul_committed" })),
      ev({ event_type: "penalty_conceded", minute: 70, second: 2, outcome: "neutral" }),
      ev({ event_type: "conceded_goal", side: "opponent", minute: 71, second: 0, metadata: { cause: "penalty" } }),
    ], 1);
    expect(a.summary.penaltiesAgainst).toBe(1);
    expect(a.summary.setPiecesAgainst).toBe(17);
    expect(a.defence.penaltiesAgainst).toBe(1);
    expect(a.defence.concededFromPenalty).toBe(1);
    expect(a.families.find(f => f.key === "penalty_against")?.totals.attempts).toBe(1);
    expect(a.families.find(f => f.key === "penalty_against")?.totals.undecided).toBe(1);
    expect(a.coverage.total).toBe(17);
  });

  it("counts own penalty awards and preserves standalone opponent kicks", () => {
    const a = analyseTeamSetPieces([
      ev({ event_type: "penalty_won", outcome: "neutral" }),
      ev({ event_type: "penalty", side: "opponent" }),
      ev({ event_type: "penalty_conceded", side: "opponent" }),
      ev({ event_type: "penalty_won", side: "opponent" }),
    ], 1);
    expect(a.summary.penaltiesFor).toBe(1);
    expect(a.summary.penaltiesAgainst).toBe(1);
  });

  it("counts an explicitly linked penalty award and kick once in totals and maps", () => {
    for (const against of [false, true]) {
      const award = ev({ event_type: against ? "penalty_conceded" : "penalty_won", outcome: "neutral" });
      const kick = ev({ event_type: "penalty", side: against ? "opponent" : "own", parent_event_id: award.id, x_start: 12, y_start: 50 });
      for (const rows of [[award, kick], [kick, award]]) {
        const a = analyseTeamSetPieces(rows, 1);
        const f = a.families.find(f => f.key === (against ? "penalty_against" : "penalty_for"));
        expect(f?.totals.attempts).toBe(1);
        expect(f?.points.map(p => p.id)).toEqual([kick.id]);
        expect(a.coverage.total).toBe(1);
      }
    }
  });

  it("never merges unlinked penalties just because their clocks or actors match", () => {
    const a = analyseTeamSetPieces([
      ev({ event_type: "penalty_conceded", minute: 70, player_id: "p1" }),
      ev({ event_type: "penalty_conceded", minute: 70, player_id: "p1" }),
    ], 1);
    expect(a.summary.penaltiesAgainst).toBe(2);
  });

  it("keeps penalty identities scoped to their match", () => {
    const a = analyseTeamSetPieces([
      ev({ event_type: "penalty_conceded", match_id: "m1", parent_event_id: "shared-parent" }),
      ev({ event_type: "penalty_conceded", match_id: "m2", parent_event_id: "shared-parent" }),
    ], 2);
    expect(a.summary.penaltiesAgainst).toBe(2);
  });

  it("counts restarts for and against us from tagged events only", () => {
    const a = analyseTeamSetPieces(
      [
        ev({ event_type: "corner_won", side: "own" }),
        ev({ event_type: "corner_won", side: "own" }),
        ev({ event_type: "corner_conceded", side: "own" }),
        ev({ event_type: "corner_won", side: "opponent" }),
        ev({ event_type: "throw_in", side: "own" }),
        ev({ event_type: "goal_kick", side: "own" }),
        ev({ event_type: "penalty", side: "own" }),
      ],
      2,
    );

    expect(a.summary.cornersFor).toBe(2);
    // A conceded corner and an opponent corner are the same situation family.
    expect(a.summary.cornersAgainst).toBe(2);
    expect(a.summary.throwIns).toBe(1);
    expect(a.summary.goalKicks).toBe(1);
    expect(a.summary.penaltiesFor).toBe(1);
    expect(a.summary.cornersForPerMatch).toBe(1);
  });

  it("keeps restarts without a location out of the maps but inside the totals", () => {
    const a = analyseTeamSetPieces(
      [
        ev({ event_type: "corner_won", x_start: 99, y_start: 5, outcome: "successful" }),
        ev({ event_type: "corner_won", outcome: "unsuccessful" }),
      ],
      1,
    );
    const f = family(a, "corner_for");

    expect(f.totals.attempts).toBe(2);
    expect(f.points).toHaveLength(1);
    expect(f.withoutLocation).toBe(1);
    expect(a.coverage.withLocation).toBe(1);
    expect(a.coverage.withoutLocation).toBe(1);
  });

  it("never invents a delivery target", () => {
    const a = analyseTeamSetPieces(
      [ev({ event_type: "corner_won", x_start: 99, y_start: 2 })],
      1,
    );
    const p = family(a, "corner_for").points[0]!;
    expect(p.endX).toBeNull();
    expect(p.endY).toBeNull();
  });
});

describe("team set pieces — shots and concessions", () => {
  it("only counts a set-piece shot when the phase was tagged", () => {
    const a = analyseTeamSetPieces(
      [
        ev({ event_type: "shot", outcome: "on_target", set_piece: "corner", minute: 10, player_id: "p1" }),
        ev({ event_type: "goal", outcome: "goal", set_piece: "free_kick", minute: 40, player_id: "p2" }),
        ev({ event_type: "shot", outcome: "off_target", minute: 70, player_id: "p3" }),
      ],
      1,
    );

    expect(a.shots.supported).toBe(true);
    expect(a.shots.taggedShots).toBe(2);
    expect(a.shots.taggedGoals).toBe(1);
    expect(a.shots.shotsWithoutTag).toBe(1);
  });

  it("reports set-piece conversion as unsupported when no phase is ever tagged", () => {
    const a = analyseTeamSetPieces([ev({ event_type: "shot", outcome: "on_target" })], 1);
    expect(a.shots.supported).toBe(false);
    expect(a.shots.taggedShots).toBe(0);
  });

  it("attributes a conceded goal to a set piece only when that cause was tagged", () => {
    const a = analyseTeamSetPieces(
      [
        ev({ event_type: "conceded_goal", metadata: { cause: "set_piece" } }),
        ev({ event_type: "conceded_goal", metadata: {} }),
      ],
      1,
    );

    expect(a.defence.concededGoals).toBe(2);
    expect(a.defence.concededFromSetPiece).toBe(1);
    expect(a.defence.concededCauseNotTagged).toBe(1);
  });
});

describe("team goalkeeping", () => {
  it("summarises tagged keeper actions and save locations", () => {
    const a = analyseTeamGoalkeeping(
      [
        ev({ event_type: "save", outcome: "successful", x_start: 3, y_start: 50 }),
        ev({ event_type: "save", outcome: "successful" }),
        ev({ event_type: "goal_kick", outcome: "successful", x_start: 5, y_start: 50 }),
      ],
      1,
    );

    expect(a.actions.saves).toBe(2);
    expect(a.actions.goalKicks).toBe(1);
    expect(a.saves.points).toHaveLength(1);
    expect(a.saves.withoutLocation).toBe(1);
  });

  it("leaves shots faced and save rate unavailable when nothing was tagged against us", () => {
    const a = analyseTeamGoalkeeping([ev({ event_type: "save", outcome: "successful" })], 1);
    expect(a.saves.shotsFaced).toBeNull();
    expect(a.saves.saveRate).toBeNull();
  });

  it("classifies distribution length and direction from the two tagged points", () => {
    const a = analyseTeamGoalkeeping(
      [
        // long, forward
        ev({
          event_type: "goal_kick",
          outcome: "successful",
          x_start: 5,
          y_start: 50,
          x_end: 70,
          y_end: 50,
        }),
        // short, forward
        ev({
          event_type: "goal_kick",
          outcome: "successful",
          x_start: 5,
          y_start: 50,
          x_end: 15,
          y_end: 50,
        }),
        // no target tagged: not classified at all
        ev({ event_type: "goal_kick", outcome: "successful", x_start: 5, y_start: 50 }),
      ],
      1,
    );

    const long = a.distribution.goalKicks.byLength.find((r) => r.key === "long")!;
    const short = a.distribution.goalKicks.byLength.find((r) => r.key === "short")!;
    expect(long.count).toBe(1);
    expect(short.count).toBe(1);
    expect(a.distribution.goalKicks.withoutTarget).toBe(1);
    expect(a.distribution.goalKicks.averageLength).not.toBeNull();
  });

  it("identifies keeper build-up passes from the squad position, never from the event", () => {
    const withKeeper = analyseTeamGoalkeeping(
      [
        ev({ event_type: "pass", outcome: "successful", player_id: "gk1" }),
        ev({ event_type: "pass", outcome: "unsuccessful", player_id: "gk1" }),
        ev({ event_type: "pass", outcome: "successful", player_id: "cb1" }),
      ],
      1,
      new Set(["gk1"]),
    );

    expect(withKeeper.buildUp.supported).toBe(true);
    expect(withKeeper.buildUp.passes).toBe(2);
    expect(withKeeper.buildUp.completed).toBe(1);
    expect(withKeeper.buildUp.basis).toBe("squad_position");

    const noKeeper = analyseTeamGoalkeeping(
      [ev({ event_type: "pass", outcome: "successful", player_id: "cb1" })],
      1,
    );
    expect(noKeeper.buildUp.supported).toBe(false);
    expect(noKeeper.buildUp.passes).toBe(0);
  });

  it("lists the unsupported fields instead of fabricating them", () => {
    const a = analyseTeamGoalkeeping([], 0);
    const text = a.notTagged.join(" ").toLowerCase();
    expect(text).toContain("save");
    expect(text.length).toBeGreaterThan(0);
  });
});

describe("keeper save rate and placement", () => {
  it("rates saves against saves + conceded goals, excluding own goals, by tagged placement", () => {
    const a = analyseTeamGoalkeeping(
      [
        ev({ id: "s1", event_type: "save", metadata: { goal_placement: "low_left" } }),
        ev({ id: "s2", event_type: "save", metadata: { goal_placement: "low_left" } }),
        ev({ id: "s3", event_type: "save" }),
        ev({ id: "g1", event_type: "conceded_goal", metadata: { goal_placement: "top_right" } }),
        ev({ id: "g2", event_type: "conceded_goal", metadata: { cause: "own_goal" } }),
      ],
      1,
    );
    expect(a.saves.keeperFaced).toBe(4);
    expect(a.saves.keeperSaveRate).toBe(75);
    expect(a.saves.ownGoalsExcluded).toBe(1);
    expect(a.placement.byHeight.find((r) => r.key === "low")).toMatchObject({ saves: 2, goals: 0 });
    expect(a.placement.byHeight.find((r) => r.key === "top")).toMatchObject({ saves: 0, goals: 1, saveRate: 0 });
    expect(a.placement.savesWithoutPlacement).toBe(1);
  });
});
