// Cross-engine consistency: the analytics metric engine, the player-statistics
// engine and the team-passing analysis must all count passes and accuracy the
// same way, because they now share one definition in the action taxonomy
// (accuracy = successful / decided × 100; untagged results are excluded).

import { describe, expect, it } from "vitest";
import { isPassEvent, passTotals } from "@/lib/matches/action-taxonomy";
import { passRatioTotals } from "@/lib/analytics/metrics/_helpers";
import { computeStatistics } from "@/lib/player-statistics";
import { analyseTeamPassing, type PassAnalysisEvent } from "@/lib/team-passing";

interface Row {
  id: string;
  match_id: string;
  event_type: string;
  outcome: string;
  side: string;
  player_id: string;
  related_player_id: string | null;
  minute: number;
  second: number;
  x_start: number;
  y_start: number;
  x_end: number;
  y_end: number;
}

let seq = 0;
function ev(p: Partial<Row> = {}): Row {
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

// 4 successful, 2 unsuccessful, 1 undecided pass-family events + 1 non-pass.
const rows: Row[] = [
  ev(),
  ev(),
  ev({ event_type: "cross" }),
  ev({ event_type: "long_ball" }),
  ev({ outcome: "unsuccessful" }),
  ev({ event_type: "cross", outcome: "unsuccessful" }),
  ev({ outcome: "neutral" }),
  ev({ event_type: "tackle", outcome: "successful" }),
];

describe("pass metrics are defined in one place", () => {
  it("the taxonomy is the reference: 7 attempts, 4 successful, accuracy 66.7%", () => {
    const t = passTotals(rows);
    expect(t.attempts).toBe(7);
    expect(t.successful).toBe(4);
    expect(t.accuracy).toBeCloseTo((4 / 6) * 100, 6);
  });

  it("analytics metrics read the same counts, on their own 0..1 scale", () => {
    const ctx = { pairs: rows.map((event) => ({ event })) } as never;
    const t = passRatioTotals(ctx);
    const ref = passTotals(rows);
    expect(t.attempts).toBe(ref.attempts);
    expect(t.successful).toBe(ref.successful);
    expect(t.accuracy).toBe(ref.accuracy);
    // The analytics contract is a 0..1 rate derived from the same accuracy.
    expect((t.accuracy ?? 0) / 100).toBeCloseTo(ref.successful / 6, 6);
  });

  it("player statistics report the same volume and accuracy", () => {
    const stats = computeStatistics({
      playerId: "p1",
      events: rows as never,
      minutes: 90,
      matches: 1,
    } as never);
    const byId = new Map(stats.map((s) => [s.id, s.value]));
    const ref = passTotals(rows);
    expect(byId.get("total_passes")).toBe(ref.attempts);
    expect(byId.get("successful_passes")).toBe(ref.successful);
    expect(byId.get("pass_accuracy")).toBeCloseTo(ref.accuracy ?? 0, 6);
  });

  it("team passing analysis agrees with the taxonomy", () => {
    const a = analyseTeamPassing(rows as unknown as PassAnalysisEvent[], 1);
    const ref = passTotals(rows);
    expect(a.volume.attempts).toBe(ref.attempts);
    expect(a.volume.completed).toBe(ref.successful);
    expect(a.volume.accuracy).toBeCloseTo(ref.accuracy ?? 0, 6);
  });

  it("the pass family itself has a single membership test", () => {
    expect(rows.filter(isPassEvent)).toHaveLength(7);
  });
});
