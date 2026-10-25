import { describe, expect, it } from "vitest";
import { DEFAULT_INCLUSION, resolveInclusion, sampleConfidence } from "@/lib/ai-analyst/match-inclusion";

const matches = [
  { id: "league", status: "completed", competition_type: "league" },
  { id: "friendly", status: "completed", competition_type: "friendly" },
  { id: "white", status: "completed", competition_type: "friendly" },
  { id: "mfalme-fc", status: "live", competition_type: "friendly" },
  { id: "test", status: "scheduled", competition_type: "friendly" },
  { id: "training", status: "completed", competition_type: "training_match" },
];

describe("AI Analyst match inclusion", () => {
  it("archived (soft-deleted) matches are never analysed, even if completed", () => {
    const s = resolveInclusion([{ id: "a", status: "completed", competition_type: "league", deleted_at: "2026-08-22" }], DEFAULT_INCLUSION);
    expect(s.included).toEqual([]);
    expect(s.excluded.archived).toEqual(["a"]);
  });
  it("always excludes training sessions and unfinished matches, includes friendlies by default", () => {
    const s = resolveInclusion(matches, DEFAULT_INCLUSION);
    expect(s.included).toEqual(["league", "friendly", "white"]);
    expect(s.excluded.unfinished).toEqual(["mfalme-fc", "test"]);
    expect(s.excluded.training).toEqual(["training"]);
  });
  it("training stays excluded even with friendlies off and manual list empty", () => {
    const s = resolveInclusion(matches, { includeFriendlies: false, manualExcluded: [] });
    expect(s.included).not.toContain("training");
    expect(s.excluded.training).toEqual(["training"]);
  });
  it("friendlies toggle removes only friendlies", () => {
    const s = resolveInclusion(matches, { ...DEFAULT_INCLUSION, includeFriendlies: false });
    expect(s.included).toEqual(["league"]);
  });
  it("manual exclusion removes only the selected match and does not mutate input", () => {
    const before = JSON.stringify(matches);
    const s = resolveInclusion(matches, { ...DEFAULT_INCLUSION, manualExcluded: ["white"] });
    expect(s.excluded.manual).toEqual(["white"]);
    expect(s.included).toEqual(["league", "friendly"]);
    expect(JSON.stringify(matches)).toBe(before);
  });
  it("confidence labels never imply certainty", () => {
    expect(sampleConfidence(1, 50).label).toBe("Single match — descriptive only");
    expect(sampleConfidence(3, 50).label).toBe("Small sample — low confidence");
    const five = sampleConfidence(5, 4);
    expect(five.label).toBeNull();
    expect(five.lowEventCount).toBe(true);
    expect(five.caveat).toContain("no sample size proves");
  });
});
