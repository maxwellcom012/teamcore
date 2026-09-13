// Derived attacking metrics on the Squad Benchmarks page: Goals − xG per 90 and
// G + A per 90 must follow the same Goals/Assists figures shown in the table.

import { describe, expect, it } from "vitest";

import { BENCHMARK_GROUPS, DERIVED_METRIC_IDS, buildBenchmarkRows } from "@/lib/team-benchmarks";
import type { PlayerAnalysis } from "@/lib/player-analysis";

function player(overrides: {
  id: string;
  minutes: number;
  goals: number;
  assists: number;
  templateId: string;
}): PlayerAnalysis {
  return {
    playerId: overrides.id,
    name: overrides.id,
    position: "AM",
    templateId: overrides.templateId,
    minutes: overrides.minutes,
    events: [],
    participations: [],
    metrics: {
      goals: { raw: overrides.goals, per90: (overrides.goals * 90) / overrides.minutes, kind: "count" },
      assists: { raw: overrides.assists, per90: (overrides.assists * 90) / overrides.minutes, kind: "count" },
    },
  } as unknown as PlayerAnalysis;
}

const winger = BENCHMARK_GROUPS.find((group) => group.id === "attacking_midfielder")!;

describe("benchmark derived attacking metrics", () => {
  const cohort = [
    player({ id: "a", minutes: 900, goals: 5, assists: 3, templateId: "winger" }),
    player({ id: "b", minutes: 450, goals: 1, assists: 1, templateId: "winger" }),
    player({ id: "c", minutes: 900, goals: 0, assists: 4, templateId: "attacking_midfielder" }),
  ];
  const rows = buildBenchmarkRows(cohort, winger, 90);

  it("exposes goals and the derived attacking metrics for wingers", () => {
    for (const id of ["goals", "xg", "goals_minus_xg", "goal_contributions", "shots", "box_touches"]) {
      expect(winger.metrics.some((metric) => metric.id === id)).toBe(true);
    }
    // xG per shot stays a strikers-only metric.
    expect(winger.metrics.some((metric) => metric.id === "xg_per_shot")).toBe(false);
    expect(DERIVED_METRIC_IDS).toContain("goals_minus_xg");
  });

  it("computes G + A per 90 from the same goals and assists counts", () => {
    const a = rows.find((row) => row.id === "a")!;
    expect(a.metrics["goal_contributions"].raw).toBe(8);
    expect(a.metrics["goal_contributions"].value).toBeCloseTo((8 * 90) / 900, 3);
    const b = rows.find((row) => row.id === "b")!;
    expect(b.metrics["goal_contributions"].value).toBeCloseTo((2 * 90) / 450, 3);
  });

  it("computes Goals − xG per 90 (no shot events means the difference is the goals rate)", () => {
    const a = rows.find((row) => row.id === "a")!;
    expect(a.metrics["goals_minus_xg"].value).toBeCloseTo((5 * 90) / 900, 3);
    const c = rows.find((row) => row.id === "c")!;
    expect(c.metrics["goals_minus_xg"].value).toBe(0);
  });

  it("flags xG-based metrics as low sample when shots are few", () => {
    for (const row of rows) {
      expect(row.metrics["xg"].lowSample).toBe(true);
      expect(row.metrics["goal_contributions"].lowSample).toBe(false);
    }
  });

  it("keeps every metric in a labelled block", () => {
    for (const group of BENCHMARK_GROUPS) {
      for (const metric of group.metrics) expect(metric.block).toBeTruthy();
    }
  });
});
