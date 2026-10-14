import { describe, it, expect } from "vitest";
import {
  analyseFlankBalance,
  analyseGameFlow,
  analyseSetPieceFollowUp,
  type FlowEvent,
} from "@/lib/team-game-flow";

let n = 0;
const ev = (p: Partial<FlowEvent>): FlowEvent => ({
  id: `e${n++}`,
  match_id: "m1",
  event_type: "pass",
  outcome: "successful",
  side: "own",
  period: "first_half",
  minute: 10,
  second: 0,
  ...p,
});

describe("team game flow", () => {
  it("bins shots, losses and leaves invalid minutes out", () => {
    const r = analyseGameFlow([
      ev({ event_type: "shot", outcome: "saved", minute: 5, x_start: 85, y_start: 50 }),
      ev({ event_type: "conceded_goal", outcome: "goal", side: "opponent", minute: 80, period: "second_half", x_start: 85, y_start: 50 }),
      ev({ event_type: "turnover_lost", outcome: "unsuccessful", minute: 47, period: "first_half" }),
      ev({ event_type: "turnover_lost", outcome: "unsuccessful", minute: 400 }),
    ]);
    expect(r.bins[0]!.shotsFor).toBe(1);
    expect(r.bins[5]!.goalsAgainst).toBe(1);
    expect(r.bins[2]!.losses).toBe(1); // 45+ first-half stoppage
    expect(r.untimed).toBe(1);
  });

  it("tracks game state after a goal", () => {
    const r = analyseGameFlow([
      ev({ event_type: "goal", outcome: "goal", minute: 10, x_start: 90, y_start: 50 }),
      ev({ event_type: "turnover_lost", outcome: "unsuccessful", minute: 30 }),
    ]);
    const lead = r.states.find((s) => s.state === "leading")!;
    expect(lead.losses).toBe(1);
    expect(lead.minutes).toBe(80);
  });

  it("splits flank losses by own half", () => {
    const r = analyseFlankBalance([
      ev({ event_type: "turnover_lost", outcome: "unsuccessful", x_start: 30, y_start: 10 }),
      ev({ event_type: "pass", x_start: 50, x_end: 75, y_start: 10, y_end: 10 }),
    ]);
    const left = r.rows.find((x) => x.channel === "left_wide")!;
    expect(left.losses).toBe(1);
    expect(left.ownHalfLosses).toBe(1);
    expect(left.attacks).toBe(1);
  });

  it("links a corner to a shot within 10 seconds, and conceded corners to shots against", () => {
    const r = analyseSetPieceFollowUp([
      ev({ event_type: "corner_won", minute: 20, second: 0, x_end: 94, y_end: 48 }),
      ev({ event_type: "shot", outcome: "saved", minute: 20, second: 6, x_start: 92, y_start: 50 }),
      ev({ event_type: "corner_conceded", minute: 60, period: "second_half" }),
      ev({ event_type: "conceded_goal", outcome: "goal", side: "opponent", minute: 60, second: 30, period: "second_half", x_start: 90, y_start: 50 }),
    ]);
    expect(r.forTaken).toBe(1);
    expect(r.forShots).toBe(1);
    expect(r.deliveries).toHaveLength(1);
    expect(r.againstTaken).toBe(1);
    expect(r.againstShots).toBe(0);
  });
});
