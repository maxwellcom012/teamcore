import { describe, it, expect } from "vitest";
import { buildFacedGoalFrame, buildGoalFrame } from "./goal-frame";
import { calculateShotXG } from "@/lib/analytics/xg/model";
const ev = (o: Record<string, unknown>) => ({ id: String(Math.random()), outcome: "successful", minute: 10, second: 0, period: "first_half", player_id: null, related_player_id: null, possession_id: null, ...o }) as never;
describe("buildFacedGoalFrame", () => {
  it("counts placed saves as saved and conceded goals as goals", () => {
    const d = buildFacedGoalFrame([
      ev({ event_type: "save", side: "own", metadata: { goal_placement: "low_left" } }),
      ev({ event_type: "conceded_goal", side: "opponent", minute: 30, x_start: 10, y_start: 50, metadata: { goal_placement: "top_right" } }),
      ev({ event_type: "save", side: "own", minute: 40 }),
    ]);
    expect(d.shots.length).toBe(2);
    expect(d.goals).toBe(1);
    expect(d.onTarget).toBe(2);
    expect(d.shots.find((s) => s.outcome === "saved")?.xgKnown).toBe(false);
  });
  it("ignores our own shots", () => {
    const d = buildFacedGoalFrame([ev({ event_type: "shot", side: "own", metadata: { goal_placement: "mid_center" } })]);
    expect(d.shots.length).toBe(0);
  });
  it("values a conceded goal 10 pitch units from our goal using the opposite target", () => {
    const event = ev({ event_type: "conceded_goal", side: "opponent", x_start: 10, y_start: 35, metadata: { goal_placement: "top_right" } });
    const d = buildFacedGoalFrame([event]);
    const expected = calculateShotXG({ id: "reference", event_type: "conceded_goal", x_start: 90, y_start: 65 }).xg;
    expect(d.xg).toBeCloseTo(expected ?? -1, 12);
    expect(d.xg).toBeGreaterThan(0.01);
    expect(d.shots[0]?.xgKnown).toBe(true);
    expect(buildGoalFrame([event]).xg).not.toBeCloseTo(d.xg, 2);
  });
  it("uses the same opposite target for already-normalized second-half shots", () => {
    const first = ev({ event_type: "shot", side: "opponent", outcome: "on_target", x_start: 12, y_start: 40, metadata: { goal_placement: "mid_center" } });
    const second = ev({ event_type: "shot", side: "opponent", outcome: "on_target", period: "second_half", x_start: 12, y_start: 40, metadata: { goal_placement: "mid_center" } });
    expect(buildFacedGoalFrame([second]).xg).toBeCloseTo(buildFacedGoalFrame([first]).xg, 12);
  });
  it("does not estimate save xG from the keeper location", () => {
    const d = buildFacedGoalFrame([ev({ event_type: "save", side: "own", x_start: 2, y_start: 50, metadata: { goal_placement: "low_left" } })]);
    expect(d.xg).toBe(0);
    expect(d.shots[0]?.xgKnown).toBe(false);
  });
  it("keeps a placed conceded goal without a shot origin unknown", () => {
    const d = buildFacedGoalFrame([ev({ event_type: "conceded_goal", side: "opponent", metadata: { goal_placement: "low_left" } })]);
    expect(d.goals).toBe(1);
    expect(d.xg).toBe(0);
    expect(d.shots[0]?.xgKnown).toBe(false);
  });
});
describe("penalty saves on the faced goal frame", () => {
  it("draws a placed penalty save using the canonical 0.79 penalty rule", () => {
    const d = buildFacedGoalFrame([ev({ event_type: "penalty_save", side: "own", metadata: { goal_placement: "low_right" } })]);
    expect(d.shots.length).toBe(1);
    expect(d.shots[0]?.outcome).toBe("saved");
    expect(d.shots[0]?.penalty).toBe(true);
    expect(d.shots[0]?.xgKnown).toBe(true);
    expect(d.shots[0]?.xg).toBe(0.79);
  });
});
describe("certified save shot origins", () => {
  it("computes save xG from the shooter, not the save endpoint", () => {
    const d = buildFacedGoalFrame([ev({ event_type: "save", side: "own", x_start: 12, y_start: 40, x_end: 2, y_end: 50, metadata: { save_geometry: "shot-origin-and-save:v1", goal_placement: "low_left" } })]);
    const expected = calculateShotXG({ id: "ref", event_type: "shot", x_start: 88, y_start: 60 }).xg;
    expect(d.shots[0]?.xgKnown).toBe(true);
    expect(d.xg).toBeCloseTo(expected ?? -1, 12);
    expect(d.xg).not.toBeCloseTo(calculateShotXG({ id: "keeper", event_type: "shot", x_start: 98, y_start: 50 }).xg ?? -1, 6);
  });
});
