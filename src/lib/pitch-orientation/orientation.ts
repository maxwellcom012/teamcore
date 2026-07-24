// High-level action classifiers built on normalized coordinates.
// All functions are pure — inputs already normalized so our team attacks toward y=100.

import { distance, type Point } from "./geometry";
import { OPP_GOAL } from "./zones";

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

// StatsBomb-style progressive action: gained meaningful ground toward goal.
// Thresholds (as % of pitch length) mirror common definitions:
//   own half → own half:      >= 30% closer to goal
//   own half → opponent half: >= 15% closer
//   opponent half:            >= 10% closer
export function isProgressiveAction(from: Point, to: Point): boolean {
  const gain = distanceTowardsGoal(from, to);
  if (gain <= 0) return false;
  const bothOwn = from.y < 50 && to.y < 50;
  const bothOpp = from.y >= 50 && to.y >= 50;
  if (bothOwn) return gain >= 30;
  if (bothOpp) return gain >= 10;
  return gain >= 15;
}
