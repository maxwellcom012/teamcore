// Attacking direction & coordinate normalization.
//
// Convention (normalized frame):
//   Our team always attacks toward y = 100.
//   Own goal at y = 0, opponent goal at y = 100.
//
// Raw attacking direction as tagged by the analyst for OUR team:
//   "btt" = bottom-to-top on the tagging canvas
//   "ttb" = top-to-bottom on the tagging canvas

import { clamp, type Point } from "./geometry";

export type AttackingDirection = "btt" | "ttb";

export function normalizeCoordinates(
  p: Point,
  direction: AttackingDirection,
): Point {
  if (direction === "btt") return { x: clamp(p.x), y: clamp(p.y) };
  // Mirror x too so our left wing stays on the left in the normalized frame.
  return { x: clamp(100 - p.x), y: clamp(100 - p.y) };
}

// Involution — same math projects a normalized point back onto raw canvas.
export function denormalizeCoordinates(
  p: Point,
  direction: AttackingDirection,
): Point {
  return normalizeCoordinates(p, direction);
}
