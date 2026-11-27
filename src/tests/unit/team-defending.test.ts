import { describe, expect, it } from "vitest";

import {
  analyseDefensiveTransitions,
  analyseTeamDefending,
  thirdOfX,
  type DefendEvent,
} from "@/lib/team-defending";
import type { MatchSequence } from "@/lib/sequences";

const ev = (p: Partial<DefendEvent> & { id: string }): DefendEvent => ({
  match_id: "m1",
  event_type: "tackle",
  outcome: "successful",
  side: "own",
  player_id: "p1",
  ...p,
});

describe("team defending — volume and success", () => {
  it("keeps volume, success and untagged results apart", () => {
    const a = analyseTeamDefending(
      [
        ev({ id: "1", event_type: "tackle", outcome: "successful", x_start: 10, y_start: 50 }),
        ev({ id: "2", event_type: "tackle", outcome: "unsuccessful", x_start: 12, y_start: 50 }),
        ev({ id: "3", event_type: "tackle", outcome: "neutral", x_start: 14, y_start: 50 }),
      ],
      1,
    );
    const tackles = a.families.find((f) => f.key === "tackle")!;
    expect(a.volume.tackles).toBe(3);
    expect(tackles.totals.successful).toBe(1);
    expect(tackles.totals.unsuccessful).toBe(1);
    expect(tackles.totals.undecided).toBe(1);
    // Success is measured only on decided actions: 1 of 2.
    expect(tackles.totals.accuracy).toBe(50);
  });

  it("excludes the opponent from our defensive work", () => {
    const a = analyseTeamDefending(
      [ev({ id: "1" }), ev({ id: "2", side: "opponent" })],
      1,
    );
    expect(a.volume.defensiveActions).toBe(1);
  });

  it("never rates an action whose result was not tagged", () => {
    const a = analyseTeamDefending(
      [ev({ id: "1", event_type: "clearance", outcome: "neutral", x_start: 5, y_start: 40 })],
      1,
    );
    expect(a.families.find((f) => f.key === "clearance")!.totals.accuracy).toBeNull();
    expect(a.allActions.points[0]!.won).toBeNull();
  });
});

describe("team defending — locations", () => {
  it("keeps actions without a location off the maps and reports them", () => {
    const a = analyseTeamDefending(
      [
        ev({ id: "1", event_type: "interception", x_start: 20, y_start: 50 }),
        ev({ id: "2", event_type: "interception" }),
      ],
      1,
    );
    expect(a.coverage.actionsWithLocation).toBe(1);
    expect(a.coverage.actionsWithoutLocation).toBe(1);
    expect(a.families.find((f) => f.key === "interception")!.points).toHaveLength(1);
  });

  it("reads thirds in our attacking orientation", () => {
    expect(thirdOfX(5)).toBe("defensive");
    expect(thirdOfX(50)).toBe("middle");
    expect(thirdOfX(95)).toBe("attacking");
  });
});

describe("team defending — recoveries", () => {
  it("counts a regain once when it was tagged twice", () => {
    const a = analyseTeamDefending(
      [
        ev({
          id: "1",
          event_type: "tackle",
          outcome: "successful",
          minute: 10,
          second: 0,
          x_start: 20,
          y_start: 50,
        }),
        ev({
          id: "2",
          event_type: "turnover_won",
          outcome: "successful",
          minute: 10,
          second: 1,
          x_start: 20,
          y_start: 50,
        }),
      ],
      1,
    );
    expect(a.volume.recoveries).toBe(1);
    expect(a.recovery.duplicateRows).toBe(1);
  });

  it("splits recoveries by third and lane", () => {
    const a = analyseTeamDefending(
      [
        ev({ id: "1", event_type: "interception", x_start: 10, y_start: 10 }),
        ev({ id: "2", event_type: "interception", x_start: 90, y_start: 50 }),
      ],
      1,
    );
    expect(a.recovery.defensiveThird).toBe(1);
    expect(a.recovery.attackingThird).toBe(1);
    expect(a.recovery.defensiveThirdByChannel.reduce((s, c) => s + c.count, 0)).toBe(1);
  });

  it("counts only a tagged loss as a loss", () => {
    const a = analyseTeamDefending(
      [
        ev({ id: "1", event_type: "turnover_lost", outcome: "unsuccessful", x_start: 30, y_start: 50 }),
        ev({ id: "2", event_type: "tackle", outcome: "unsuccessful", x_start: 30, y_start: 50 }),
      ],
      1,
    );
    expect(a.volume.losses).toBe(1);
  });
});

describe("team defending — goals against us", () => {
  it("keeps an untagged cause as Not tagged and never invents a scorer", () => {
    const a = analyseTeamDefending(
      [
        ev({
          id: "g1",
          event_type: "conceded_goal",
          side: "opponent",
          outcome: "successful",
          minute: 55,
        }),
      ],
      1,
    );
    expect(a.concession.goals).toBe(1);
    expect(a.concession.rows[0]!.cause).toBeNull();
    expect(a.concession.rows[0]!.scorer).toBeNull();
    expect(a.concession.causeNotTagged).toBe(1);
    expect(a.concession.byCause.find((c) => c.key === "not_tagged")!.count).toBe(1);
    expect(a.concession.laneUnknown).toBe(1);
  });

  it("reads a tagged cause and scorer literally", () => {
    const a = analyseTeamDefending(
      [
        ev({
          id: "g1",
          event_type: "conceded_goal",
          side: "opponent",
          minute: 12,
          x_start: 30,
          y_start: 12,
          x_end: 8,
          y_end: 50,
          metadata: { cause: "set_piece", scorer_name: "9 — Opponent" },
        }),
      ],
      1,
    );
    const row = a.concession.rows[0]!;
    expect(row.cause).toBe("set_piece");
    expect(row.scorer).toBe("9 — Opponent");
    expect(row.origin).toEqual({ x: 30, y: 12 });
    expect(row.finish).toEqual({ x: 8, y: 50 });
    // No lane tag, so the lane is marked as derived from the origin point.
    expect(row.lane.source).toBe("derived");
    expect(a.concession.withDerivedLane).toBe(1);
  });

  it("marks a lane as tagged only when the tag exists", () => {
    const a = analyseTeamDefending(
      [
        ev({
          id: "g1",
          event_type: "conceded_goal",
          side: "opponent",
          x_start: 30,
          y_start: 90,
          metadata: { channel: "centre" },
        }),
      ],
      1,
    );
    expect(a.concession.rows[0]!.lane).toEqual({ channel: "centre", source: "tagged" });
    expect(a.concession.withTaggedLane).toBe(1);
  });
});

describe("team defending — recovery to attack", () => {
  const seq = (p: Partial<MatchSequence> & { id: string }): MatchSequence =>
    ({
      match_id: "m1",
      sequence_type: "regain_to_attack",
      metrics: { finalThirdEntry: null, shots: 0, goals: 0, startThird: "defensive" },
      ...p,
    }) as unknown as MatchSequence;

  it("rates reach only on sequences that can be judged", () => {
    const r = analyseDefensiveTransitions([
      seq({
        id: "s1",
        metrics: { finalThirdEntry: true, shots: 1, goals: 0, startThird: "defensive" },
      } as never),
      seq({
        id: "s2",
        metrics: { finalThirdEntry: false, shots: 0, goals: 0, startThird: "middle" },
      } as never),
      seq({
        id: "s3",
        metrics: { finalThirdEntry: null, shots: 0, goals: 0, startThird: "defensive" },
      } as never),
    ]);
    expect(r.sequences).toBe(3);
    expect(r.measurable).toBe(2);
    expect(r.reachedFinalThird).toBe(1);
    expect(r.toFinalThird).toBe(50);
    expect(r.producedShot).toBe(1);
    expect(r.startedInDefensiveThird).toBe(2);
  });

  it("returns no rate when there is nothing to rate", () => {
    const r = analyseDefensiveTransitions([]);
    expect(r.toFinalThird).toBeNull();
    expect(r.toShot).toBeNull();
    expect(r.toGoal).toBeNull();
  });
});

describe("team defending — pressing territory", () => {
  it("counts opponent-half work from our own located events only", () => {
    const a = analyseTeamDefending(
      [
        ev({ id: "1", event_type: "interception", x_start: 60, y_start: 50 }),
        ev({ id: "2", event_type: "tackle", x_start: 30, y_start: 50 }),
        ev({ id: "3", event_type: "pass", x_start: 80, y_start: 50 }),
        ev({ id: "4", event_type: "tackle", side: "opponent", x_start: 90, y_start: 50 }),
      ],
      2,
    );
    expect(a.pressing.oppHalfDefensiveActions).toBe(1);
    expect(a.pressing.oppHalfDefensiveShare).toBe(50);
    expect(a.pressing.finalThirdActions).toBe(1);
    expect(a.pressing.locatedActions).toBe(3);
  });
});
