// Named tactical zones on the normalized pitch (our team attacks toward y=100).
// Dimensions follow FIFA laws mapped onto a 100x100 grid.
//   Penalty area:     40.32m / 68m  ≈ 59.3% wide,  16.5m / 105m ≈ 15.7% deep
//   Six-yard box:     18.32m / 68m  ≈ 26.9% wide,   5.5m / 105m ≈  5.2% deep
//   Center circle r:   9.15m / ~half ≈ ~9% (visual only)

import type { Point } from "./geometry";

// x-boundaries are symmetric around 50.
export const OPP_PENALTY_AREA = { xMin: 20.35, xMax: 79.65, yMin: 84.3, yMax: 100 };
export const OPP_SIX_YARD_BOX = { xMin: 36.55, xMax: 63.45, yMin: 94.8, yMax: 100 };
export const OWN_PENALTY_AREA = { xMin: 20.35, xMax: 79.65, yMin: 0, yMax: 15.7 };
export const OWN_SIX_YARD_BOX = { xMin: 36.55, xMax: 63.45, yMin: 0, yMax: 5.2 };

function inBox(p: Point, b: { xMin: number; xMax: number; yMin: number; yMax: number }): boolean {
  return p.x >= b.xMin && p.x <= b.xMax && p.y >= b.yMin && p.y <= b.yMax;
}

export function inOpponentPenaltyArea(p: Point): boolean { return inBox(p, OPP_PENALTY_AREA); }
export function inOpponentSixYardBox(p: Point): boolean { return inBox(p, OPP_SIX_YARD_BOX); }
export function inOwnPenaltyArea(p: Point): boolean { return inBox(p, OWN_PENALTY_AREA); }
export function inOwnSixYardBox(p: Point): boolean { return inBox(p, OWN_SIX_YARD_BOX); }

export function enteredPenaltyArea(from: Point, to: Point): boolean {
  return !inOpponentPenaltyArea(from) && inOpponentPenaltyArea(to);
}

export function enteredOwnPenaltyArea(from: Point, to: Point): boolean {
  return !inOwnPenaltyArea(from) && inOwnPenaltyArea(to);
}

// Half-space & channel lanes (5 vertical channels on a 100-wide pitch).
export type Channel = "left_wing" | "left_half_space" | "central" | "right_half_space" | "right_wing";

export function getChannel(p: Point): Channel {
  if (p.x < 20) return "left_wing";
  if (p.x < 37) return "left_half_space";
  if (p.x < 63) return "central";
  if (p.x < 80) return "right_half_space";
  return "right_wing";
}

// Opponent goal center in normalized frame.
export const OPP_GOAL: Point = { x: 50, y: 100 };
export const OWN_GOAL: Point = { x: 50, y: 0 };
