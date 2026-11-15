import { describe, expect, it } from "vitest";
import { buildFinalThirdBreakdown, originOf, zoneOfShot, type FTEvent } from "./engine";
import { analyseTeamAttacking } from "@/lib/team-attacking";

let n = 0;
const ev = (o: Partial<FTEvent>): FTEvent => ({ id: `e${++n}`, match_id: "m", period: "1", minute: 10, second: 0, event_type: "pass", outcome: "successful", side: "own", player_id: "p1", x_start: 80, y_start: 50, x_end: 90, y_end: 50, ...o });

describe("final-third engine", () => {
  it("shot totals equal the canonical attacking analysis", () => {
    const evs = [ev({ event_type: "shot", outcome: "on_target", x_start: 90 }), ev({ event_type: "shot", outcome: "off_target", minute: 30 }), ev({ event_type: "goal", outcome: "goal", minute: 60, x_start: 95 })];
    const b = buildFinalThirdBreakdown(evs, 1);
    const a = analyseTeamAttacking(evs, 1);
    expect(b.kpis.shots).toBe(a.shots.attempts);
    expect(b.shots.length).toBe(a.shots.attempts);
    expect(b.kpis.goals).toBe(1);
  });
  it("origin: set-piece field wins; otherwise last own action within 10s", () => {
    const shot = ev({ event_type: "shot", minute: 20, second: 0 });
    expect(originOf({ ...shot, set_piece: "corner" }, [], false).origin).toBe("corner");
    expect(originOf(shot, [ev({ event_type: "cross", minute: 19, second: 55 })], false).origin).toBe("cross");
    expect(originOf(shot, [ev({ event_type: "cross", minute: 19, second: 40 })], false).origin).toBe("untagged");
    expect(originOf(shot, [ev({ event_type: "cross", minute: 19, second: 58, side: "opponent" })], false).origin).toBe("untagged");
  });
  it("zones use 5.5m / 16.5m box geometry", () => {
    expect(zoneOfShot(97, 50)).toBe("six_yard");
    expect(zoneOfShot(88, 50)).toBe("box");
    expect(zoneOfShot(75, 50)).toBe("outside");
  });
  it("crosses split by start side, ignoring opponent crosses", () => {
    const b = buildFinalThirdBreakdown([ev({ event_type: "cross", y_start: 10 }), ev({ event_type: "cross", y_start: 90, outcome: "unsuccessful" }), ev({ event_type: "cross", side: "opponent" })], 1);
    expect(b.crosses).toMatchObject({ left: 1, leftOk: 1, right: 1, rightOk: 0 });
    expect(b.kpis.crossAccuracy).toBe(50);
  });
});
