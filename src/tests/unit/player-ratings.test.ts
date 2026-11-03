import { describe, expect, it } from "vitest";
import {
  matchRating,
  ratingBand,
  RATING_BASE,
  RATING_MAX,
  RATING_MIN,
  RATING_VERSION,
} from "@/lib/player-ratings";
import type { PlayerMetricValue } from "@/lib/match-player-stats";

const v = (attempted: number, successful: number | null = null): PlayerMetricValue => ({
  attempted,
  successful,
});

const QUIET_90: Record<string, PlayerMetricValue> = {
  passes: v(40, 32),
  touches: v(55),
};

describe("player match ratings", () => {
  it("a quiet full match sits at the base rating", () => {
    const r = matchRating(QUIET_90, 90, "CM");
    expect(r.rating).toBeGreaterThanOrEqual(5.5);
    expect(r.rating).toBeLessThanOrEqual(7.0);
    expect(r.minutesAssumed).toBe(false);
    expect(r.lowMinutes).toBe(false);
    expect(r.version).toBe(RATING_VERSION);
  });

  it("goals and assists raise the rating decisively", () => {
    const quiet = matchRating(QUIET_90, 90, "ST").rating;
    const decisive = matchRating(
      { ...QUIET_90, goals: v(2), assists: v(1), shots: v(4, 3) },
      90,
      "ST",
    ).rating;
    expect(decisive).toBeGreaterThan(quiet + 1.5);
  });

  it("possession losses and fouls pull the rating down", () => {
    const clean = matchRating(QUIET_90, 90, "CM").rating;
    const sloppy = matchRating(
      { ...QUIET_90, possession_lost: v(12), fouls_committed: v(5) },
      90,
      "CM",
    ).rating;
    expect(sloppy).toBeLessThan(clean);
  });

  it("position weights differ: identical counts rate a striker and a centre-back differently", () => {
    const counts = {
      ...QUIET_90,
      goals: v(1),
      tackles: v(6, 5),
      interceptions: v(4),
      clearances: v(5),
    };
    const st = matchRating(counts, 90, "ST").rating;
    const cb = matchRating(counts, 90, "CB").rating;
    expect(st).not.toBe(cb);
  });

  it("per-90 normalization: a 45-minute substitute is judged by rate, not volume", () => {
    const half = matchRating({ ...QUIET_90, goals: v(1) }, 45, "ST").rating;
    const full = matchRating({ ...QUIET_90, goals: v(1) }, 90, "ST").rating;
    expect(half).toBeGreaterThan(full);
  });

  it("unknown minutes assume a full match and are flagged", () => {
    const r = matchRating(QUIET_90, null, "CM");
    expect(r.minutesAssumed).toBe(true);
    expect(r.lowMinutes).toBe(false);
  });

  it("short cameos are flagged as a low sample", () => {
    const r = matchRating(QUIET_90, 15, "CM");
    expect(r.lowMinutes).toBe(true);
  });

  it("never leaves the 1.0–10.0 scale, however extreme the counts", () => {
    const hero = matchRating(
      { goals: v(5), assists: v(3), saves: v(12, 12), passes: v(80, 76) },
      90,
      "ST",
    );
    const disaster = matchRating(
      { possession_lost: v(40), fouls_committed: v(15), passes: v(50, 10) },
      90,
      "CM",
    );
    expect(hero.rating).toBeLessThanOrEqual(RATING_MAX);
    expect(disaster.rating).toBeGreaterThanOrEqual(RATING_MIN);
  });

  it("is deterministic and an empty match returns exactly the base", () => {
    const a = matchRating({}, 90, "RB");
    const b = matchRating({}, 90, "RB");
    expect(a.rating).toBe(RATING_BASE);
    expect(a).toEqual(b);
  });

  it("bands cover the scale edges", () => {
    expect(ratingBand(5.9)).toBe("below_average");
    expect(ratingBand(6.5)).toBe("average");
    expect(ratingBand(7.4)).toBe("good");
    expect(ratingBand(8.3)).toBe("excellent");
    expect(ratingBand(9.2)).toBe("outstanding");
  });
});
