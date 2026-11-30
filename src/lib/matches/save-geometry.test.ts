import { describe, expect, it } from "vitest";
import { facedSaveXG, hasSaveShotOrigin, saveGeometryMetadata, taggingEventDef } from "./save-geometry";
import { analyseTeamGoalkeeping, type SetPieceEvent } from "@/lib/team-set-pieces/analysis";

describe("save tagging geometry", () => {
  it("asks for both points on a certified save", () => {
    expect(taggingEventDef("save", true)?.needsStart).toBe(true);
    expect(taggingEventDef("save", true)?.needsEnd).toBe(true);
    expect(taggingEventDef("save", false)?.needsEnd).toBe(false);
  });
  it("roundtrips explicit certification without certifying legacy saves", () => {
    expect(hasSaveShotOrigin(JSON.parse(JSON.stringify(saveGeometryMetadata("save", true))))).toBe(true);
    expect(hasSaveShotOrigin(saveGeometryMetadata("save", false))).toBe(false);
  });
  it("uses 0.79 for a saved penalty without coordinates or placement", () => {
    expect(facedSaveXG({ id: "p", event_type: "penalty_save", x_start: null, y_start: null })).toBe(0.79);
  });
  it("retains unavailable xG for a historical keeper location", () => {
    expect(facedSaveXG({ id: "s", event_type: "save", x_start: 2, y_start: 50 })).toBeNull();
  });
  it("keeps save maps at the save endpoint and xG coverage independent of placement", () => {
    const events: SetPieceEvent[] = [
      { id: "s", match_id: "m", event_type: "save", outcome: "successful", side: "own", x_start: 12, y_start: 40, x_end: 2, y_end: 50, metadata: saveGeometryMetadata("save", true) },
      { id: "p", match_id: "m", event_type: "penalty_save", outcome: "successful", side: "own" },
      { id: "old", match_id: "m", event_type: "save", outcome: "successful", side: "own", x_start: 3, y_start: 45 },
    ];
    const result = analyseTeamGoalkeeping(events, 1);
    expect(result.saves.points.find((p) => p.id === "s")?.x).toBe(2);
    expect(result.saves.points.find((p) => p.id === "s")?.y).toBe(50);
    expect(result.saves.xgKnown).toBe(2);
    expect(result.saves.xgUnknown).toBe(1);
    expect(result.saves.xg).toBeGreaterThan(0.79);
  });
});