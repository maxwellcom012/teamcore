import { describe, expect, it } from "vitest";
import { analyseTeamPassing, zoneOf, ZONE_COUNT, type PassAnalysisEvent } from "@/lib/team-passing";

let seq = 0;
function pass(p: Partial<PassAnalysisEvent> = {}): PassAnalysisEvent {
  seq += 1;
  return {
    id: `e${seq}`,
    match_id: "m1",
    event_type: "pass",
    outcome: "successful",
    side: "own",
    player_id: "p1",
    related_player_id: "p2",
    minute: 1,
    second: 0,
    x_start: 30,
    y_start: 50,
    x_end: 60,
    y_end: 50,
    ...p,
  };
}

describe("team passing analysis", () => {
  it("counts volume and completion using decided passes only", () => {
    const a = analyseTeamPassing(
      [pass(), pass({ outcome: "unsuccessful" }), pass({ outcome: "neutral" })],
      1,
    );
    expect(a.volume.attempts).toBe(3);
    expect(a.volume.decided).toBe(2);
    expect(a.volume.accuracy).toBe(50);
    expect(a.coverage.undecided).toBe(1);
  });

  it("ignores opponent events entirely", () => {
    const a = analyseTeamPassing([pass(), pass({ side: "opponent" })], 1);
    expect(a.volume.attempts).toBe(1);
  });

  it("keeps every zone in the grid and reports untagged zones as empty", () => {
    const a = analyseTeamPassing([pass({ x_start: 10, y_start: 50 })], 1);
    expect(a.zones).toHaveLength(ZONE_COUNT);
    const from = zoneOf(10, 50)!;
    expect(a.zones[from.index]!.attempts).toBe(1);
    const empty = a.zones.filter((z) => z.attempts === 0);
    expect(empty.every((z) => z.accuracy === null)).toBe(true);
  });

  it("builds the origin → destination matrix from completed passes with both ends only", () => {
    const a = analyseTeamPassing(
      [
        pass(),
        pass({ outcome: "unsuccessful" }),
        pass({ x_end: null, y_end: null }),
      ],
      1,
    );
    const total = a.matrix.reduce((s, c) => s + c.count, 0);
    expect(total).toBe(1);
    expect(a.matrixMax).toBe(1);
  });

  it("never invents a direction for a pass with no end point", () => {
    const a = analyseTeamPassing([pass({ x_end: null })], 1);
    expect(a.direction.unmeasurable).toBe(1);
    expect(a.direction.forward + a.direction.sideways + a.direction.backward).toBe(0);
  });

  it("reads progression along the oriented pitch", () => {
    const a = analyseTeamPassing([pass({ x_start: 20, x_end: 60 }), pass({ x_start: 60, x_end: 58 })], 1);
    expect(a.progression.measurable).toBe(2);
    expect(a.progression.progressive).toBe(1);
  });

  it("only forms combinations from a tagged receiver", () => {
    const a = analyseTeamPassing([pass(), pass({ related_player_id: null })], 1);
    expect(a.combinations).toHaveLength(1);
    expect(a.combinations[0]).toMatchObject({ from: "p1", to: "p2", count: 1 });
    expect(a.coverage.withReceiver).toBe(1);
  });

  it("places network nodes at the average tagged origin", () => {
    const a = analyseTeamPassing(
      [pass({ x_start: 20, y_start: 40 }), pass({ x_start: 40, y_start: 60 })],
      1,
    );
    const node = a.network.nodes.find((n) => n.playerId === "p1")!;
    expect(node.x).toBe(30);
    expect(node.y).toBe(50);
  });

  it("links passes to shots only inside the same tagged possession", () => {
    const a = analyseTeamPassing(
      [
        pass({ possession_id: "poss-1", minute: 1, second: 0 }),
        pass({ possession_id: null }),
        {
          ...pass({ possession_id: "poss-1", minute: 1, second: 20 }),
          event_type: "shot",
          outcome: "goal",
        },
      ],
      1,
    );
    expect(a.shotLinks.linkable).toBe(1);
    expect(a.shotLinks.unlinkable).toBe(1);
    expect(a.shotLinks.passesToShot).toBe(1);
    expect(a.shotLinks.passesToGoal).toBe(1);
  });

  it("reports no link at all when possession is not tagged", () => {
    const a = analyseTeamPassing([pass({ possession_id: null })], 1);
    expect(a.shotLinks.linkable).toBe(0);
    expect(a.shotLinks.passesToShot).toBe(0);
  });

  it("counts final third and box entries from tagged ends", () => {
    const a = analyseTeamPassing(
      [
        pass({ x_start: 50, x_end: 70, y_end: 50 }),
        pass({ x_start: 70, x_end: 90, y_end: 50 }),
      ],
      1,
    );
    expect(a.phases.finalThirdEntries).toBe(1);
    expect(a.phases.passesIntoBox).toBe(1);
    expect(a.phases.boxEntries).toBe(1);
  });
});

describe("pass sonars & box entries", () => {
  const base = { match_id: "m", side: "own", player_id: "p1", event_type: "pass", outcome: "successful" };
  it("sonar sector completions equal flow measured passes per zone", () => {
    const evs = [
      { ...base, id: "a", x_start: 10, y_start: 50, x_end: 30, y_end: 50 },
      { ...base, id: "b", x_start: 10, y_start: 50, x_end: 10, y_end: 70 },
      { ...base, id: "c", x_start: 10, y_start: 50, x_end: 30, y_end: 50, outcome: "failed" },
    ] as PassAnalysisEvent[];
    const a = analyseTeamPassing(evs, 1);
    for (const z of a.sonar) {
      const done = z.sectors.reduce((n, s) => n + s.completed, 0);
      expect(done).toBe(a.flow[z.zone]!.measured);
    }
    const zone = zoneOf(10, 50)!.index;
    expect(a.sonar[zone]!.measured).toBe(3);
    expect(a.sonar[zone]!.sectors[0]!.attempts).toBe(2);
  });
  it("classifies cutbacks from the byline strip and counts failed entries as lost", () => {
    const evs = [
      { ...base, id: "cut", x_start: 97, y_start: 12, x_end: 88, y_end: 50 },
      { ...base, id: "tb", event_type: "through_ball", x_start: 70, y_start: 50, x_end: 90, y_end: 50, outcome: "failed" },
      { ...base, id: "out", x_start: 40, y_start: 50, x_end: 60, y_end: 50 },
    ] as PassAnalysisEvent[];
    const a = analyseTeamPassing(evs, 1);
    const byId = Object.fromEntries(a.boxEntries.entries.map((e) => [e.id, e]));
    expect(byId.cut?.kind).toBe("cutback");
    expect(byId.tb?.kind).toBe("through_ball");
    expect(byId.tb?.result).toBe("lost");
    expect(byId.out).toBeUndefined();
  });
});
