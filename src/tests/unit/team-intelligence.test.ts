// Team Intelligence — Phase 8.9.
//
// The layer must never upgrade a small sample into a claim, never invent a
// concession cause, and must always carry evidence, sample size and matches.

import { describe, expect, it } from "vitest";

import {
  MIN_PATTERN_SAMPLE,
  QUALITY_LEAD,
  buildTeamIntelligence,
  qualityOf,
} from "@/lib/team-intelligence";
import { analyseTeamDefending, type DefendEvent } from "@/lib/team-defending";
import { analyseTeamPassing, type PassAnalysisEvent } from "@/lib/team-passing";

const dev = (p: Partial<DefendEvent> & { id: string }): DefendEvent => ({
  match_id: "m1",
  event_type: "tackle",
  outcome: "successful",
  side: "own",
  player_id: "p1",
  ...p,
});

const pass = (p: Partial<PassAnalysisEvent> & { id: string }): PassAnalysisEvent =>
  ({
    match_id: "m1",
    event_type: "pass",
    outcome: "successful",
    side: "own",
    player_id: "p1",
    related_player_id: "p2",
    x_start: 20,
    y_start: 50,
    x_end: 60,
    y_end: 50,
    ...p,
  }) as PassAnalysisEvent;

describe("team intelligence — quality gating", () => {
  it("calls anything below the minimum sample insufficient data", () => {
    expect(qualityOf(MIN_PATTERN_SAMPLE - 1)).toBe("insufficient_data");
    expect(qualityOf(MIN_PATTERN_SAMPLE)).toBe("limited_sample");
    expect(qualityOf(50)).toBe("reliable");
  });

  it("never upgrades a partial or insufficient engine reliability", () => {
    expect(qualityOf(500, "partial")).toBe("limited_sample");
    expect(qualityOf(500, "insufficient_data")).toBe("insufficient_data");
  });

  it("fixes the wording by quality so no page can over-state a finding", () => {
    expect(QUALITY_LEAD.reliable).toBe("Observed pattern");
    expect(QUALITY_LEAD.limited_sample).toBe("Limited sample");
    expect(QUALITY_LEAD.insufficient_data).toBe("Insufficient data");
  });
});

describe("team intelligence — evidence contract", () => {
  const passes = Array.from({ length: 12 }, (_, i) =>
    pass({ id: `p${i}`, player_id: "p1", related_player_id: "p2" }),
  );

  const report = buildTeamIntelligence(
    {
      matchIds: ["m1", "m2"],
      matches: 2,
      passing: analyseTeamPassing(passes, 2),
      defending: analyseTeamDefending(
        [
          dev({ id: "d1", event_type: "recovery", x_start: 20, y_start: 40 }),
          dev({ id: "d2", event_type: "recovery", x_start: 25, y_start: 50 }),
          dev({ id: "d3", event_type: "interception", x_start: 30, y_start: 60 }),
        ],
        2,
      ),
    },
    { nameOf: (id) => `Name ${id}` },
  );

  it("gives every pattern evidence, a sample, a sample label and matches", () => {
    expect(report.patterns.length).toBeGreaterThan(0);
    for (const p of report.patterns) {
      expect(p.evidence.length).toBeGreaterThan(0);
      expect(p.metricLabel.length).toBeGreaterThan(0);
      expect(p.metricValue.length).toBeGreaterThan(0);
      expect(p.sampleLabel.length).toBeGreaterThan(0);
      expect(p.dataQuality.length).toBeGreaterThan(0);
      expect(p.sample).toBeGreaterThanOrEqual(0);
      expect(p.matches).toBe(2);
      expect(p.matchIds).toEqual(["m1", "m2"]);
      expect(p.lead).toBe(QUALITY_LEAD[p.quality]);
    }
  });

  it("groups patterns and counts them by quality", () => {
    const grouped = report.groups.reduce((s, g) => s + g.patterns.length, 0);
    expect(grouped).toBe(report.patterns.length);
    const counted =
      report.counts.reliable + report.counts.limited_sample + report.counts.insufficient_data;
    expect(counted).toBe(report.patterns.length);
  });

  it("names the most repeated passing combination from tagged receivers only", () => {
    const combo = report.patterns.find((p) => p.id === "passing.top_combination")!;
    expect(combo.statement).toContain("Name p1");
    expect(combo.statement).toContain("Name p2");
    expect(combo.quality).toBe("reliable");
  });

  it("states its own limitations", () => {
    expect(report.limitations.length).toBeGreaterThan(0);
  });
});

describe("team intelligence — honest missing data", () => {
  it("never infers a concession cause when none was tagged", () => {
    const report = buildTeamIntelligence({
      matchIds: ["m1"],
      matches: 1,
      defending: analyseTeamDefending(
        [dev({ id: "g1", event_type: "conceded_goal", outcome: "neutral", side: "opponent" })],
        1,
      ),
    });
    const cause = report.patterns.find((p) => p.id === "concession.top_cause")!;
    expect(cause.quality).toBe("insufficient_data");
    expect(cause.lead).toBe("Insufficient data");
    expect(cause.statement).toContain("never inferred");
  });

  it("produces no patterns when no analysis is supplied", () => {
    const report = buildTeamIntelligence({ matchIds: [], matches: 0 });
    expect(report.patterns).toEqual([]);
    expect(report.groups).toEqual([]);
  });
});
