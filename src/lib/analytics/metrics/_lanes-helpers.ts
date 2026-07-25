// Lane / half-space classifiers on the normalized pitch (0..100 in x).
// Analytics never hard-code x bounds; every "wide/central/half-space" test
// goes through this module.

import type { EventPair } from "../core/analytics-context";
import type { Point } from "@/lib/pitch-orientation";

export type LaneThree = "left" | "central" | "right";
export type LaneFive =
  | "left_wing"
  | "left_halfspace"
  | "central"
  | "right_halfspace"
  | "right_wing";

// 3-lane split (thirds of x).
export function laneThreeOf(pt: Point | null): LaneThree | null {
  if (!pt) return null;
  if (pt.x < 100 / 3) return "left";
  if (pt.x < 200 / 3) return "central";
  return "right";
}

// Canonical 5-lane band split used by half-space analytics.
export function laneFiveOf(pt: Point | null): LaneFive | null {
  if (!pt) return null;
  const x = pt.x;
  if (x < 20) return "left_wing";
  if (x < 37) return "left_halfspace";
  if (x < 63) return "central";
  if (x < 80) return "right_halfspace";
  return "right_wing";
}

export function isWide(pt: Point | null): boolean {
  const l = laneThreeOf(pt);
  return l === "left" || l === "right";
}
export function isCentral(pt: Point | null): boolean {
  return laneThreeOf(pt) === "central";
}
export function isHalfSpace(pt: Point | null): boolean {
  const l = laneFiveOf(pt);
  return l === "left_halfspace" || l === "right_halfspace";
}
export function isLeftHalf(pt: Point | null): boolean {
  return pt != null && pt.x < 50;
}
export function isRightHalf(pt: Point | null): boolean {
  return pt != null && pt.x >= 50;
}

export function pairStart(p: EventPair): Point | null {
  return p.context.start;
}
export function pairEnd(p: EventPair): Point | null {
  return p.context.end;
}
