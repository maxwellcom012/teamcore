// Restarts and clearances must ask for a start point, an end point and a
// result, otherwise the set-piece and GK maps have nothing to draw and the
// completion / average-length rows can never be computed.
import { describe, it, expect } from "vitest";
import { EVENT_DEFS } from "@/lib/matches/event-schema";

const KEYS = ["goal_kick", "throw_in", "corner_won", "corner_conceded", "clearance"] as const;

describe("set-piece and clearance tagging requirements", () => {
  for (const key of KEYS) {
    it(`${key} captures start, end and a result`, () => {
      const def = EVENT_DEFS.find((d) => d.type === key);
      expect(def, `${key} must exist in the taxonomy`).toBeTruthy();
      expect(def!.needsStart).toBe(true);
      expect(def!.needsEnd).toBe(true);
      expect(def!.outcomes).toContain("successful");
      expect(def!.outcomes).toContain("unsuccessful");
    });
  }

  it("keeps neutral available so historical events stay readable", () => {
    for (const key of KEYS) {
      const def = EVENT_DEFS.find((d) => d.type === key)!;
      expect(def.outcomes).toContain("neutral");
    }
  });
});
