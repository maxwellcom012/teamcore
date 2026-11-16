import { describe, expect, it } from "vitest";
import { buildTransitionBreakdown, regainTone, type SeqMeta } from "./engine";
import { analyseDefensivePossessionLoss } from "@/lib/team-defending/possession-loss";
import type { TeamTransitionAnalysis, AttackingTransitionRow, DefensiveTransitionRow } from "@/lib/team-transitions";

const att = (id: string, o: Partial<AttackingTransitionRow>): AttackingTransitionRow => ({
  sequenceId: id, matchId: "m1", regainSource: "interception", regainThird: "middle", regainChannel: "central",
  start: { x: 20, y: 40 }, end: { x: 30, y: 80 }, firstAction: "pass", firstActionPlayerId: "p1",
  passes: 2, completedPasses: 2, progressiveActions: 1, thirdsEntered: 1, reachedFinalThird: false, boxEntry: false,
  shots: 0, shotsOnTarget: 0, goals: 0, outcome: "loss" as never, players: ["p1"], events: 3, timingReliable: true, videoAvailable: false, ...o,
});
const def = (id: string, o: Partial<DefensiveTransitionRow>): DefensiveTransitionRow => ({
  sequenceId: id, matchId: "m1", lossReason: "turnover_lost", lossThird: "defensive", lossChannel: "left",
  loss: { x: 10, y: 20 }, lossPlayerId: "p2", lossAction: "turnover_lost", defensiveActions: 0, recovered: false,
  concededLinked: false, outcome: "not_tagged", provenance: { minute: 12, second: 5 } as never, ...o,
});

function fixture() {
  const rows = [att("a1", {}), att("a2", { shots: 1, shotsOnTarget: 1, goals: 1, reachedFinalThird: true }), att("a3", { shots: 2, regainThird: "attacking" })];
  const drows = [def("d1", { recovered: true, outcome: "ball_recovered" }), def("d2", { concededLinked: true, outcome: "goal_conceded" }), def("d3", { loss: null, lossThird: null })];
  const t = {
    matches: 2,
    attacking: { rows, bySource: [{ key: "interception", label: "Interception", count: 3, share: 100 }], byRegainThird: [], byRegainChannel: [], byFirstAction: [], byOutcome: [],
      funnel: { transitions: 3, spatiallyMeasurable: 3, reachedFinalThird: 1, boxEntries: 0, withShot: 2, withShotOnTarget: 1, withGoal: 1, toFinalThird: 33.33, toBox: 0, toShot: 66.67, toShotOnTarget: 33.33, toGoal: 33.33 }, players: [] },
    defensive: { rows: drows, byLossReason: [], byLossThird: [], byOutcome: [], total: 3, recovered: 1, conceded: 1, recoveryRate: 33.33 },
    trends: [], coverage: {} as never,
  } as unknown as TeamTransitionAnalysis;
  const meta = new Map<string, SeqMeta>([["a1", { period: "first_half", minute: 10, second: 0, fast: true }], ["a2", { period: "first_half", minute: 30, second: 7, fast: null }], ["a3", { period: "second_half", minute: 60, second: 0, fast: false }]]);
  return { t, loss: analyseDefensivePossessionLoss(drows), meta };
}

describe("transition review engine", () => {
  it("takes regain and loss totals straight from the canonical layers", () => {
    const { t, loss, meta } = fixture();
    const b = buildTransitionBreakdown(t, loss, meta);
    expect(b.kpis.regains).toBe(3);
    expect(b.kpis.withShot).toBe(2);
    expect(b.kpis.possessionsLost).toBe(loss.total);
    expect(b.kpis.recovered).toBe(1);
    expect(b.kpis.concededAfterLoss).toBe(1);
    expect(b.defensive.withoutLocation).toBe(1);
  });
  it("counts fast attacks only where the sequence engine gave a tempo verdict", () => {
    const { t, loss, meta } = fixture();
    const b = buildTransitionBreakdown(t, loss, meta);
    expect(b.kpis.fastAttacks).toBe(1);
    expect(b.kpis.fastKnown).toBe(2);
    expect(b.coverage.fastUnknown).toBe(1);
  });
  it("converts engine points (x width, y length) to report frame and lists shot transitions in order", () => {
    const { t, loss, meta } = fixture();
    const b = buildTransitionBreakdown(t, loss, meta);
    expect(b.attacking.regainPoints[0]).toMatchObject({ x: 40, y: 20 });
    expect(b.attacking.dangerous.map((d) => d.sequenceId)).toEqual(["a2", "a3"]);
    expect(b.attacking.dangerous[0]!.clock).toBe("30:07");
    expect(b.attacking.thirdConversion.find((x) => x.third === "attacking")!.withShot).toBe(1);
  });
  it("tones regains by the furthest canonical outcome", () => {
    expect(regainTone(att("x", { goals: 1, shots: 1 }))).toBe("goal");
    expect(regainTone(att("x", { shots: 1 }))).toBe("shot");
    expect(regainTone(att("x", { reachedFinalThird: true }))).toBe("final_third");
    expect(regainTone(att("x", {}))).toBe("none");
  });
});
