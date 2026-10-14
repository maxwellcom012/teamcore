// Shared pitch geometry predicates used by derived visualizations.
// Pure presentation helpers over the existing normalized 0-100 coordinates —
// no analytics, no new metrics, no persistence.

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

export const FINAL_THIRD_X = 200 / 3; // 66.67
// The drawn penalty area starts at 125.25 in the 150-wide pitch space, i.e.
// 83.5 in normalized 0-100 units. Keeping the predicate on the same number as
// the white line is what stops markers rendering just outside the box.
export const BOX_X = 83.5;
/** Mirror of BOX_X — our own penalty area, where opponent situations happen. */
export const DEF_BOX_X = 16.5;
export const BOX_Y_MIN = 21;
export const BOX_Y_MAX = 79;

/** Long delivery threshold in normalized pitch units (~26 m of a 105 m pitch). */
export const LONG_DELIVERY = 25;

/** Length class of a delivery; null when no end point was tagged. */
export function isLongDelivery(len: number | null): boolean | null {
  return len == null ? null : len >= LONG_DELIVERY;
}

export function inFinalThird(x: number | null | undefined): boolean {
  return x != null && x >= FINAL_THIRD_X;
}

export function inPenaltyBox(x: number | null | undefined, y: number | null | undefined): boolean {
  return x != null && y != null && x >= BOX_X && y >= BOX_Y_MIN && y <= BOX_Y_MAX;
}

/** Our own penalty area — used for opponent situations against our goal. */
export function inDefensiveBox(x: number | null | undefined, y: number | null | undefined): boolean {
  return x != null && y != null && x <= DEF_BOX_X && y >= BOX_Y_MIN && y <= BOX_Y_MAX;
}

/**
 * We only analyse our own team. Opponent-tagged events exist purely as
 * situations against us (a conceded goal, a shot on our goal), so their
 * "box" is our own penalty area, not the opposition one.
 */
export function inBoxForSide(
  e: OverlayEvent,
  x: number | null | undefined,
  y: number | null | undefined,
): boolean {
  return e.side === "opponent" ? inDefensiveBox(x, y) : inPenaltyBox(x, y);
}

/**
 * The point a box/zone map should both test and draw: where the ball action
 * ended when the event has an end point, otherwise where it started.
 */
export function touchPoint(e: OverlayEvent): { x: number; y: number } | null {
  if (e.x_end != null && e.y_end != null) return { x: e.x_end, y: e.y_end };
  if (e.x_start != null && e.y_start != null) return { x: e.x_start, y: e.y_start };
  return null;
}

/** True when the drawn touch point itself lies inside the relevant box. */
export function touchInBox(e: OverlayEvent): boolean {
  const p = touchPoint(e);
  return !!p && inBoxForSide(e, p.x, p.y);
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

/** Long pass: tagged long ball, or any pass ≥ 30 m on a 105 × 68 m pitch. */
export function isLongPass(e: OverlayEvent): boolean {
  if (e.event_type === "long_ball") return true;
  if (e.x_start == null || e.y_start == null || e.x_end == null || e.y_end == null) return false;
  return Math.hypot((e.x_end - e.x_start) * 1.05, (e.y_end - e.y_start) * 0.68) >= 30;
}
