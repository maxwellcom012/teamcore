// Attacking direction per period and coordinate normalization.
// Convention (normalized frame):
//   Our team always attacks toward y = 100.
//   Our goal is at y = 0. Opponent goal is at y = 100.

import { clamp, type Point } from "./geometry";

// Raw attacking direction as tagged by the analyst for OUR team in a given half.
// "btt" = bottom-to-top on the tagging canvas (y increases toward attacking goal).
// "ttb" = top-to-bottom on the tagging canvas (y decreases toward attacking goal).
export type AttackingDirection = "btt" | "ttb";

export type MatchPeriod =
  | "first_half"
  | "second_half"
  | "extra_time_first"
  | "extra_time_second"
  | "penalties";

export interface OrientationConfig {
  firstHalf: AttackingDirection;
  secondHalf: AttackingDirection;
  // Extra time typically mirrors normal halves; default to first/second if omitted.
  extraTimeFirst?: AttackingDirection;
  extraTimeSecond?: AttackingDirection;
}

export function getAttackingDirection(
  config: OrientationConfig,
  period: MatchPeriod,
): AttackingDirection {
  switch (period) {
    case "first_half":
      return config.firstHalf;
    case "second_half":
      return config.secondHalf;
    case "extra_time_first":
      return config.extraTimeFirst ?? config.firstHalf;
    case "extra_time_second":
      return config.extraTimeSecond ?? config.secondHalf;
    case "penalties":
      // Penalty shootout has no meaningful attacking direction; fall back.
      return config.secondHalf;
  }
}

// Flip raw pitch coordinates into the normalized frame where our team
// always attacks toward y=100. If the analyst is tagging on the opponent's
// side (ttb), we invert the y-axis (and mirror x to keep left/right stable
// from our team's perspective — i.e. our left wing stays on the left).
export function normalizeCoordinates(
  p: Point,
  direction: AttackingDirection,
): Point {
  if (direction === "btt") return { x: clamp(p.x), y: clamp(p.y) };
  return { x: clamp(100 - p.x), y: clamp(100 - p.y) };
}

// Inverse of normalizeCoordinates — take a point in our-team frame and
// project it back onto raw canvas coordinates for the given direction.
export function denormalizeCoordinates(
  p: Point,
  direction: AttackingDirection,
): Point {
  return normalizeCoordinates(p, direction); // involution
}
