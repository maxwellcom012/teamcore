// Shared pitch geometry predicates used by derived visualizations.
// Pure presentation helpers over the existing normalized 0-100 coordinates —
// no analytics, no new metrics, no persistence.

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

export const FINAL_THIRD_X = 200 / 3; // 66.67
export const BOX_X = 83;
export const BOX_Y_MIN = 21;
export const BOX_Y_MAX = 79;

export function inFinalThird(x: number | null | undefined): boolean {
  return x != null && x >= FINAL_THIRD_X;
}

export function inPenaltyBox(x: number | null | undefined, y: number | null | undefined): boolean {
  return x != null && y != null && x >= BOX_X && y >= BOX_Y_MIN && y <= BOX_Y_MAX;
}

/** A pass that meaningfully advances the ball upfield. */
export function isProgressive(e: OverlayEvent): boolean {
  if (e.x_start == null || e.x_end == null) return false;
  const gain = e.x_end - e.x_start;
  if (gain <= 0) return false;
  if (e.x_start < 50) return gain >= 15;
  return gain >= 10;
}

/** A pass whose end point is in the final third while the start point isn't. */
export function isFinalThirdEntry(e: OverlayEvent): boolean {
  return !inFinalThird(e.x_start) && inFinalThird(e.x_end);
}

export function endsInBox(e: OverlayEvent): boolean {
  return inPenaltyBox(e.x_end, e.y_end);
}

export function startsInBox(e: OverlayEvent): boolean {
  return inPenaltyBox(e.x_start, e.y_start);
}

/** Straight-line length of a two-point event in normalized units. */
export function eventLength(e: OverlayEvent): number | null {
  if (e.x_start == null || e.y_start == null || e.x_end == null || e.y_end == null) return null;
  const dx = e.x_end - e.x_start;
  const dy = e.y_end - e.y_start;
  return Math.sqrt(dx * dx + dy * dy);
}

export type PassDirection = "forward" | "backward" | "lateral";

export function passDirection(e: OverlayEvent): PassDirection | null {
  if (e.x_start == null || e.x_end == null) return null;
  const dx = e.x_end - e.x_start;
  if (dx > 3) return "forward";
  if (dx < -3) return "backward";
  return "lateral";
}
