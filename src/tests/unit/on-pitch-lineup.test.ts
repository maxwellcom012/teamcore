import { describe, expect, it } from "vitest";
import { deriveOnPitchLineup } from "@/lib/matches/on-pitch-lineup";

describe("on-pitch lineup", () => {
  it("replaces the outgoing player in the same formation slot", () => {
    const squad = [
      { id: "s1", player_id: "starter", role: "starter", shirt_number: 4, position_code: "RCB", is_captain: false },
      { id: "s2", player_id: "sub", role: "substitute", shirt_number: 14, position_code: "CB", is_captain: false },
    ];
    const result = deriveOnPitchLineup(squad, [
      { id: "in", event_type: "substitution_in", player_id: "sub", related_player_id: "starter", minute: 60, second: 0 },
      { id: "out", event_type: "substitution_out", player_id: "starter", related_player_id: "sub", minute: 60, second: 0 },
    ]);
    expect(result.slots.get("RCB")).toBe("sub");
    expect(result.activePlayerIds.has("starter")).toBe(false);
    expect(result.availableSubstituteIds.has("sub")).toBe(false);
  });
});