import { describe, expect, it } from "vitest";
import { playerMatchRadarInput, type MatchPlayerSummary } from "@/lib/match-player-stats";

function player(
  id: string,
  minutes: number | null,
  passes: number,
): MatchPlayerSummary {
  return {
    playerId: id,
    name: id,
    minutes,
    counts: { passes: { attempted: passes, successful: passes, unsuccessful: 0 } },
  } as unknown as MatchPlayerSummary;
}

describe("player match radar per 90", () => {
  it("returns null per-90 when minutes are unknown instead of assuming 90", () => {
    const p = player("a", null, 10);
    const out = playerMatchRadarInput(p, [p]);
    expect(out.series[0].values["passes"]?.raw).toBe(10);
    expect(out.series[0].values["passes"]?.per).toBeNull();
  });

  it("uses real minutes for per-90", () => {
    const p = player("a", 45, 10);
    const out = playerMatchRadarInput(p, [p]);
    expect(out.series[0].values["passes"]?.per).toBe(20);
  });

  it("aggregates squad totals over squad minutes rather than averaging ratios", () => {
    const target = player("t", 90, 0);
    const a = player("a", 90, 10); // 10 per 90
    const b = player("b", 9, 10); // 100 per 90
    const out = playerMatchRadarInput(target, [target, a, b]);
    const squad = out.series[1].values["passes"];
    // aggregate: 20 actions / 99 minutes * 90 = 18.2 (not (10+100)/2 = 55)
    expect(squad?.per).toBe(18.2);
  });
});
