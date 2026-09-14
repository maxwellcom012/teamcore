import { describe, expect, it } from "vitest";

import {
  GK_DISTRIBUTION,
  GOALKEEPING,
  IN_POSSESSION,
  OUT_OF_POSSESSION,
  SET_PIECES,
  groupsForPlayer,
  isGoalkeeper,
} from "@/components/player-profile/stat-groups";
import { getMetric } from "@/lib/player-analysis";

describe("my stats groups", () => {
  it("every grouped metric id exists in the shared metric registry", () => {
    const all = [
      ...IN_POSSESSION,
      ...OUT_OF_POSSESSION,
      ...SET_PIECES,
      ...GOALKEEPING,
      ...GK_DISTRIBUTION,
    ];
    for (const id of all) {
      expect(getMetric(id), `missing metric: ${id}`).toBeTruthy();
    }
  });

  it("goalkeepers read a goalkeeping-led layout, outfielders do not", () => {
    const gk = groupsForPlayer({ position: "GK", templateId: "goalkeeper" });
    expect(gk.map((g) => g.key)).toEqual(["goalkeeping", "distribution", "set_pieces"]);

    const out = groupsForPlayer({ position: "CB", templateId: "centre_back" });
    expect(out.map((g) => g.key)).toEqual([
      "in_possession",
      "out_of_possession",
      "set_pieces",
    ]);
    expect(out.some((g) => g.key === "goalkeeping")).toBe(false);
  });

  it("recognises a keeper by position or by template", () => {
    expect(isGoalkeeper({ position: "gk" })).toBe(true);
    expect(isGoalkeeper({ position: null, templateId: "goalkeeper" })).toBe(true);
    expect(isGoalkeeper({ position: "ST", templateId: "striker" })).toBe(false);
  });

  it("set pieces cover corners, free kicks, throw-ins, goal kicks and penalties", () => {
    for (const id of [
      "corners_won",
      "corners_conceded",
      "free_kicks",
      "throw_ins",
      "goal_kicks",
      "penalties",
    ]) {
      expect(SET_PIECES).toContain(id);
    }
  });
});
