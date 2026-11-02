import { describe, expect, it } from "vitest";
import {
  cuesForSource,
  filterCounts,
  formatClock,
  matchesFilter,
} from "@/lib/player-team-match/cues";

const cue = (type: string, startMs: number | null, sourceId = "s1") => ({
  type,
  period: "first_half",
  sourceId,
  startMs,
  endMs: null,
});

describe("team video cues", () => {
  it("sorts chronologically and keeps only cues for the source within duration", () => {
    const out = cuesForSource(
      [cue("pass", 9000), cue("goal", 3000), cue("shot", 1000, "s2"), cue("corner", null), cue("pass", 99_000)],
      "s1",
      60_000,
    );
    expect(out.map((c) => c.startMs)).toEqual([3000, 9000]);
  });

  it("marks goals and shots only from goal/shot event types", () => {
    const out = cuesForSource([cue("goal", 1), cue("shot", 2), cue("pass", 3)], "s1");
    expect(out.filter((c) => matchesFilter(c, "goals")).map((c) => c.type)).toEqual(["goal"]);
    expect(out.filter((c) => matchesFilter(c, "shots")).map((c) => c.type)).toEqual(["goal", "shot"]);
    expect(filterCounts(out).all).toBe(3);
  });

  it("puts unknown types under other", () => {
    expect(cuesForSource([cue("mystery_thing", 1)], "s1")[0].category).toBe("other");
  });

  it("formats mm:ss", () => {
    expect(formatClock(754_000)).toBe("12:34");
  });
});
