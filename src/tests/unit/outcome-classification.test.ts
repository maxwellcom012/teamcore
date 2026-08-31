import { describe, expect, it } from "vitest";

import {
  classifyOutcome,
  isGoalEvent,
  isShotAttempt,
  isShotOnTarget,
  isShotOutcomeKnown,
  shotTotals,
} from "@/lib/matches/outcome-classification";

describe("outcome classification", () => {
  it("reads the new football shot results", () => {
    expect(classifyOutcome("shot", "goal").countsAsGoal).toBe(true);
    expect(classifyOutcome("shot", "on_target").countsAsOnTarget).toBe(true);
    expect(classifyOutcome("shot", "off_target").countsAsFailure).toBe(true);
    expect(classifyOutcome("shot", "blocked").countsAsBlocked).toBe(true);
  });

  it("keeps historical shot values readable", () => {
    // Legacy data was always displayed as On target / Off target.
    expect(isShotOnTarget({ event_type: "shot", outcome: "successful" })).toBe(true);
    expect(isShotOnTarget({ event_type: "shot", outcome: "unsuccessful" })).toBe(false);
    expect(isShotOutcomeKnown({ event_type: "shot", outcome: "unsuccessful" })).toBe(true);
  });

  it("never guesses a meaning for an unmapped result", () => {
    const c = classifyOutcome("shot", "something_new");
    expect(c.known).toBe(false);
    expect(c.countsAsOnTarget).toBe(false);
    expect(isShotOutcomeKnown({ event_type: "shot", outcome: "something_new" })).toBe(false);
  });

  it("treats a standalone goal event as a scored shot", () => {
    const goal = { event_type: "goal", outcome: "neutral" };
    expect(isShotAttempt(goal)).toBe(true);
    expect(isGoalEvent(goal)).toBe(true);
    expect(isShotOnTarget(goal)).toBe(true);
  });

  it("excludes own goals from shot totals", () => {
    const totals = shotTotals([
      { event_type: "own_goal", outcome: "neutral" },
      { event_type: "shot", outcome: "goal" },
      { event_type: "shot", outcome: "on_target" },
      { event_type: "shot", outcome: "off_target" },
      { event_type: "shot", outcome: "blocked" },
      { event_type: "shot", outcome: "mystery" },
    ]);
    expect(totals.attempts).toBe(5);
    expect(totals.goals).toBe(1);
    expect(totals.onTarget).toBe(2);
    expect(totals.blocked).toBe(1);
    expect(totals.offTarget).toBe(1);
    expect(totals.unknown).toBe(1);
    // Accuracy denominator excludes the unclassified shot.
    expect(totals.accuracy).toBeCloseTo((2 / 4) * 100);
  });
});
