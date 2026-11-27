// High-level action classifiers built on normalized coordinates.
// All functions are pure — inputs already normalized so our team attacks toward y=100.

import { distance, type Point } from "./geometry";
import { OPP_GOAL } from "./zones";
import { isProgressivePass } from "@/lib/player-analysis/core/metrics";

// Lateral tolerance (in normalized units) below which an action is considered
// neither forward nor backward. ~5% of pitch length ≈ 5 metres.
const LATERAL_TOLERANCE = 5;

export function isForwardAction(from: Point, to: Point): boolean {
  return to.y - from.y > LATERAL_TOLERANCE;
}

export function isBackwardAction(from: Point, to: Point): boolean {
  return from.y - to.y > LATERAL_TOLERANCE;
}

export function isLateralAction(from: Point, to: Point): boolean {
  return Math.abs(to.y - from.y) <= LATERAL_TOLERANCE;
}

// Signed progress towards opponent goal (positive = advanced, negative = retreated).
export function distanceTowardsGoal(from: Point, to: Point): number {
  return distance(from, OPP_GOAL) - distance(to, OPP_GOAL);
}

// Progressive action = the canonical international rule (isProgressivePass /
// isProgressiveCarry in player-analysis/core/metrics). Points here are
// normalized with length on y (attacking toward y=100) and width on x, so the
// axes are swapped into the canonical (length, width) order.
export function isProgressiveAction(from: Point, to: Point): boolean {
  return isProgressivePass(from.y, from.x, to.y, to.x);
}
