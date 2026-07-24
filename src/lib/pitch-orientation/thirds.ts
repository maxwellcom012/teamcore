// Pitch thirds and halves in the normalized frame (our team attacks toward y=100).

import type { Point } from "./geometry";

export type PitchThird = "defensive" | "middle" | "attacking";
export type FieldHalf = "own" | "opponent";

const DEF_THIRD_MAX = 100 / 3;
const MID_THIRD_MAX = (2 * 100) / 3;

export function getPitchThird(normalized: Point): PitchThird {
  if (normalized.y < DEF_THIRD_MAX) return "defensive";
  if (normalized.y < MID_THIRD_MAX) return "middle";
  return "attacking";
}

export function getFieldHalf(normalized: Point): FieldHalf {
  return normalized.y < 50 ? "own" : "opponent";
}

// Did the action move the ball from one third into a more advanced third?
export function crossedThird(from: Point, to: Point): boolean {
  const a = getPitchThird(from);
  const b = getPitchThird(to);
  return thirdIndex(b) > thirdIndex(a);
}

export function crossedMiddleThird(from: Point, to: Point): boolean {
  return getPitchThird(from) !== "middle" && getPitchThird(to) === "middle"
    || getPitchThird(from) === "defensive" && thirdIndex(getPitchThird(to)) >= 1;
}

export function enteredFinalThird(from: Point, to: Point): boolean {
  return getPitchThird(from) !== "attacking" && getPitchThird(to) === "attacking";
}

export function leftDefensiveThird(from: Point, to: Point): boolean {
  return getPitchThird(from) === "defensive" && getPitchThird(to) !== "defensive";
}

function thirdIndex(t: PitchThird): number {
  return t === "defensive" ? 0 : t === "middle" ? 1 : 2;
}
