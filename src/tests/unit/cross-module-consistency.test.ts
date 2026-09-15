// Cross-module consistency: shots and goals must be identical wherever they
// are shown — Match Visualization, Team Analysis, Player Analysis, reports and
// exports all read from these same shared resolvers.

import { describe, expect, it } from "vitest";
import {
  resolveShotAttempts,
  resolvedShotTotals,
  duplicateShotRows,
} from "@/lib/matches/shot-resolution";
import { isGoalEvent, isShotAttempt, isShotOnTarget } from "@/lib/matches/outcome-classification";
import { getTeamStatistic } from "@/lib/team-statistics";
import { getMetric } from "@/lib/player-analysis/core/metrics";
import type { AnalysisEvent } from "@/lib/player-analysis/core/types";

interface Row {
  id: string;
  match_id: string;
  event_type: string;
  outcome: string | null;
  side: string;
  player_id: string;
  related_player_id: string | null;
  period: string;
  minute: number;
  second: number;
  x_start: number;
  y_start: number;
  x_end: number | null;
  y_end: number | null;
}

let n = 0;
function ev(p: Partial<Row> = {}): Row {
  n += 1;
  return {
    id: `e${n}`,
    match_id: "m1",
    event_type: "shot",
    outcome: "on_target",
    side: "own",
    player_id: "p1",
    related_player_id: null,
    period: "first_half",
    minute: 10,
    second: 0,
    x_start: 90,
    y_start: 50,
    x_end: 100,
    y_end: 50,
    ...p,
  };
}

// A realistic tagging set: 3 shots (one scored and ALSO tagged as a separate
// goal row at the same moment — the classic double tag), 1 off-target shot,
// 1 penalty scored, plus a pass that must never count as a shot.
const rows: Row[] = [
  ev({ id: "s1", outcome: "on_target", minute: 10, second: 0 }),
  ev({ id: "s2", outcome: "goal", minute: 22, second: 5 }),
  ev({ id: "g2", event_type: "goal", outcome: "successful", minute: 22, second: 8 }),
  ev({ id: "s3", outcome: "off_target", minute: 35, second: 0 }),
  ev({ id: "pk", event_type: "penalty", outcome: "successful", minute: 70, second: 0 }),
  ev({ id: "pass1", event_type: "pass", outcome: "successful", x_start: 30 }),
];

describe("shot and goal counting is shared", () => {
  it("pairs a goal row with its shot instead of counting the attempt twice", () => {
    const attempts = resolveShotAttempts(rows);
    // s1, s2(+g2 paired), s3, pk = 4 attempts, never 5.
    expect(attempts.length).toBe(4);
    expect(duplicateShotRows(rows).map((r) => r.id)).toEqual(["g2"]);
  });

  it("counts the same totals through the shared resolver", () => {
    const t = resolvedShotTotals(rows);
    expect(t.attempts).toBe(4);
    expect(t.goals).toBe(2); // the paired goal and the scored penalty
    expect(t.onTarget).toBeGreaterThanOrEqual(t.goals);
  });

  it("Team Analysis reports exactly the resolver's numbers", () => {
    const totals = resolvedShotTotals(rows);
    const ctx = { events: rows } as never;
    expect(getTeamStatistic("shots")!.compute(ctx)).toBe(totals.attempts);
    expect(getTeamStatistic("shots_on_target")!.compute(ctx)).toBe(totals.onTarget);
  });

  it("Player Analysis reports the same shot count for the same events", () => {
    const totals = resolvedShotTotals(rows);
    const ctx = {
      playerId: "p1",
      events: rows as unknown as AnalysisEvent[],
      participations: [],
      minutes: 90,
    };
    expect(getMetric("shots")!.compute(ctx)).toBe(totals.attempts);
  });

  it("never treats a pass as a shot in any module", () => {
    const pass = rows.find((r) => r.id === "pass1")!;
    expect(isShotAttempt(pass)).toBe(false);
    expect(isShotOnTarget(pass)).toBe(false);
    expect(isGoalEvent(pass)).toBe(false);
  });

  it("a standalone goal row still counts as a goal on its own", () => {
    const only = [ev({ id: "solo", event_type: "goal", outcome: "successful" })];
    expect(resolvedShotTotals(only).goals).toBe(1);
    expect(resolvedShotTotals(only).attempts).toBe(1);
  });
});
