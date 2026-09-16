import { describe, expect, it } from "vitest";
import { outcomeLabel } from "@/lib/matches/outcome-labels";

// Regression: every shot result used to fall through to "Blocked", so goals and
// on/off-target attempts all read "Blocked" in hover cards and event lists.
describe("outcomeLabel — shot results", () => {
  it("labels each recorded shot result with its real meaning", () => {
    expect(outcomeLabel("shot", "goal")).toBe("Goal");
    expect(outcomeLabel("shot", "on_target")).toBe("On target");
    expect(outcomeLabel("shot", "saved")).toBe("Saved");
    expect(outcomeLabel("shot", "off_target")).toBe("Off target");
    expect(outcomeLabel("shot", "wide")).toBe("Off target");
    expect(outcomeLabel("shot", "post")).toBe("Hit post");
    expect(outcomeLabel("shot", "blocked")).toBe("Blocked");
  });

  it("never guesses an untagged shot result", () => {
    expect(outcomeLabel("shot", "neutral")).toBe("Result not recorded");
    expect(outcomeLabel("shot", "")).toBe("Result not recorded");
  });

  it("keeps legacy shot values readable", () => {
    expect(outcomeLabel("shot", "successful")).toBe("On target");
    expect(outcomeLabel("shot", "unsuccessful")).toBe("Off target");
  });

  it("labels goal and own-goal events", () => {
    expect(outcomeLabel("goal", "neutral")).toBe("Goal");
    expect(outcomeLabel("penalty", "successful")).toBe("Goal");
    expect(outcomeLabel("penalty", "unsuccessful")).toBe("Off target");
    expect(outcomeLabel("own_goal", "neutral")).toBe("Own goal");
  });

  it("leaves non-shot families untouched", () => {
    expect(outcomeLabel("pass", "successful")).toBe("Successful");
    expect(outcomeLabel("interception", "neutral")).toBe("Neutral");
  });
});
