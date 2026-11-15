import { describe, expect, it } from "vitest";
import { buildDefensiveBreakdown, type DREvent } from "@/lib/defensive-review/engine";

let n = 0;
const ev = (p: Partial<DREvent>): DREvent => ({
  id: `e${++n}`, match_id: "m1", period: "2", minute: 80, second: 0, event_type: null, outcome: null,
  side: "own", player_id: null, x_start: null, y_start: null, ...p,
});

describe("defensive breakdown engine", () => {
  it("attributes a conceded goal after a corner to the corner, with the failed clearance as a factor", () => {
    const r = buildDefensiveBreakdown([
      ev({ event_type: "corner_conceded", second: 10, x_start: 0, y_start: 0 }),
      ev({ event_type: "clearance", outcome: "unsuccessful", second: 14, x_start: 4, y_start: 50, player_id: "p1" }),
      ev({ event_type: "conceded_goal", second: 22, x_start: 3.5, y_start: 50 }),
    ], 1);
    expect(r.kpis.goals).toBe(1);
    expect(r.chances[0].cause).toBe("corner");
    expect(r.chances[0].factors).toContain("failed_clearance");
    expect(r.clearanceZones.sixYard).toBe(1);
    expect(r.players[0].playerId).toBe("p1");
  });

  it("ignores events older than 20 seconds and reports untagged triggers honestly", () => {
    const r = buildDefensiveBreakdown([
      ev({ event_type: "corner_conceded", second: 0 }),
      ev({ event_type: "save", second: 40 }),
    ], 1);
    expect(r.chances).toHaveLength(1);
    expect(r.chances[0].result).toBe("saved");
    expect(r.chances[0].cause).toBe("untagged");
  });

  it("counts a shot and the keeper's save of it as one chance", () => {
    const r = buildDefensiveBreakdown([
      ev({ event_type: "shot", side: "opponent", outcome: "on_target", second: 5, x_start: 90, y_start: 50 }),
      ev({ event_type: "save", second: 6 }),
    ], 1);
    expect(r.kpis.chances).toBe(1);
    expect(r.chances[0].x).toBe(10);
  });
});

describe("penalty chains", () => {
  it("anchors a penalty goal's chain on the penalty award even when the kick is much later", () => {
    const r = buildDefensiveBreakdown([
      ev({ event_type: "free_kick_conceded", minute: 69, second: 54, outcome: "neutral" }),
      ev({ event_type: "clearance", minute: 69, second: 54, outcome: "unsuccessful", player_id: "p2" }),
      ev({ event_type: "penalty_conceded", minute: 70, second: 2, outcome: "neutral" }),
      ev({ event_type: "conceded_goal", minute: 71, second: 42 }),
    ], 1);
    expect(r.chances[0].cause).toBe("free_kick");
    expect(r.chances[0].factors).toEqual(expect.arrayContaining(["failed_clearance", "penalty"]));
  });
});
