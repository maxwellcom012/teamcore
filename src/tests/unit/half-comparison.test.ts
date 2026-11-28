import { describe, expect, it } from "vitest";
import { compareHalves, type HalfEvent } from "@/lib/half-comparison/engine";

let n = 0;
const ev = (p: Partial<HalfEvent>): HalfEvent => ({
  id: `e${n++}`, event_type: "tackle", outcome: "successful", side: "own",
  period: "first_half", minute: 10, second: 0, player_id: "p1", x_start: 50, y_start: 50, ...p,
});

describe("compareHalves", () => {
  it("splits defensive actions by half and third, and reports the deeper block", () => {
    const events = [
      ev({ x_start: 20 }), ev({ x_start: 50 }), ev({ x_start: 80 }), ev({ x_start: 55 }),
      ev({ period: "second_half", minute: 60, x_start: 10 }),
      ev({ period: "second_half", minute: 70, x_start: 15 }),
      ev({ period: "second_half", minute: 80, x_start: 20 }),
      ev({ period: "second_half", minute: 85, x_start: 60 }),
    ];
    const r = compareHalves(events);
    expect(r.halves.first_half.actionsByThird).toEqual({ defensive: 1, middle: 2, attacking: 1 });
    expect(r.halves.first_half.deepActionShare).toBe(25);
    expect(r.halves.second_half.deepActionShare).toBe(75);
    expect(r.findings.some((f) => f.startsWith("The block dropped"))).toBe(true);
  });

  it("puts stoppage-time minutes in the last window of their own half", () => {
    const r = compareHalves([ev({ minute: 47 }), ev({ period: "second_half", minute: 50 })]);
    expect(r.windows.map((w) => [w.half, w.label])).toEqual([
      ["first_half", "30'–45'+"],
      ["second_half", "45'–60'"],
    ]);
  });

  it("ignores events outside the two regular halves", () => {
    const r = compareHalves([ev({ period: "extra_time_first" })]);
    expect(r.halves.first_half.events + r.halves.second_half.events).toBe(0);
  });
});

describe("compareHalves timing", () => {
  it("hides 15-minute windows when most events have no match minute", () => {
    const r = compareHalves([ev({ minute: 0, second: 0 }), ev({ minute: 0, second: 0 }), ev({ minute: 20 })]);
    expect(r.timingReliable).toBe(false);
    expect(r.windows).toEqual([]);
  });
});
