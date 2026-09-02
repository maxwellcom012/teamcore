// Validation of the Player Analysis analytical profile (Phase 4).

import { describe, expect, it } from "vitest";
import {
  DEVELOPMENT_SCORE,
  METRIC_DRILLDOWN,
  PROFILE_MIN_MINUTES,
  STRENGTH_SCORE,
  buildPlayerProfile,
  EVENT_MAPS,
  getTemplate,
  type PlayerAnalysis,
  type RadarScore,
} from "@/lib/player-analysis";

const template = getTemplate("center_back");

const score = (metricId: string, s: number, extra: Partial<RadarScore> = {}): RadarScore => ({
  metricId,
  label: metricId.replace(/_/g, " "),
  score: s,
  value: s,
  raw: s,
  per90: s,
  kind: "count",
  basis: "cohort",
  cohortSize: 8,
  ...extra,
});

const player = (minutes: number): PlayerAnalysis => ({
  playerId: "p1",
  name: "Test Player",
  position: "CB",
  jerseyNumber: 5,
  templateId: "center_back",
  matches: 6,
  starts: 6,
  minutes,
  minutesPerMatch: minutes / 6,
  metrics: {},
  events: [],
});

describe("buildPlayerProfile", () => {
  it("caps strengths and development areas at three each, one per category", () => {
    const p = buildPlayerProfile(player(540), template, [
      score("progressive_passes", 95),
      score("forward_passes", 90), // same category as progression → not repeated
      score("possession_won", 88),
      score("clearances", 80),
      score("blocks", 75),
      score("aerial_duel_success", 92, { kind: "percent" }),
      score("pass_accuracy", 20, { kind: "percent" }),
      score("final_third_passes", 10),
    ]);
    expect(p.strengths.length).toBeLessThanOrEqual(3);
    expect(p.developments.length).toBeLessThanOrEqual(3);
    expect(new Set(p.strengths.map((s) => s.category)).size).toBe(p.strengths.length);
    expect(p.strengths[0]!.metricId).toBe("progressive_passes");
    expect(p.confidence).toBe("sufficient");
  });

  it("withholds every claim below the minutes threshold", () => {
    const p = buildPlayerProfile(player(PROFILE_MIN_MINUTES - 1), template, [
      score("progressive_passes", 99),
    ]);
    expect(p.strengths).toHaveLength(0);
    expect(p.developments).toHaveLength(0);
    expect(p.confidence).toBe("limited_sample");
    expect(p.summary).toMatch(/not enough playing time/i);
  });

  it("ignores unreliable, low-sample and reference-scaled axes", () => {
    const p = buildPlayerProfile(player(540), template, [
      score("pass_accuracy", 99, { kind: "percent", reliability: "unreliable" }),
      score("aerial_duel_success", 98, { kind: "percent", lowSample: true }),
      score("clearances", 97, { basis: "reference" }),
      score("blocks", 96, { cohortSize: 2 }),
    ]);
    expect(p.strengths).toHaveLength(0);
    expect(p.confidence).toBe("no_benchmark");
  });

  it("uses analytical wording without negative labels", () => {
    const p = buildPlayerProfile(player(540), template, [score("progressive_passes", 12)]);
    expect(p.developments[0]!.text).toMatch(/Below cohort level/);
    expect(p.developments[0]!.text.toLowerCase()).not.toMatch(/\bbad\b|\bpoor\b|\bweak\b/);
  });

  it("keeps thresholds ordered and mid-range axes uncalled", () => {
    expect(STRENGTH_SCORE).toBeGreaterThan(DEVELOPMENT_SCORE);
    const p = buildPlayerProfile(player(540), template, [score("clearances", 50)]);
    expect(p.strengths).toHaveLength(0);
    expect(p.developments).toHaveLength(0);
    expect(p.summary).toMatch(/Balanced/);
  });

  it("points every drill-down at a real event map + filter", () => {
    for (const [metricId, d] of Object.entries(METRIC_DRILLDOWN)) {
      const map = EVENT_MAPS.find((m) => m.id === d.mapId);
      expect(map, `${metricId} → ${d.mapId}`).toBeDefined();
      expect(
        map!.filters.some((f) => f.id === d.filterId),
        `${metricId} → ${d.mapId}/${d.filterId}`,
      ).toBe(true);
    }
  });
});
