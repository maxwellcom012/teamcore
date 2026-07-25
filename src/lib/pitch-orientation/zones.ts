// Football geometry primitives — single source of truth.
//
// Everything spatial (goals, boxes, arcs, corridors, half-spaces, distance/angle
// to goal, tactical grids…) belongs in this namespace. Analytics modules must
// import geometry from here rather than re-deriving it.

import type { Point } from "./geometry";
import { distance } from "./geometry";
import type { PitchLayout } from "./layouts";

// -- Fixed reference points (normalized frame, our team attacks toward y=100)

export const OPP_GOAL: Point = { x: 50, y: 100 };
export const OWN_GOAL: Point = { x: 50, y: 0 };

// -- Boxes (FIFA laws scaled onto 100x100)
// Penalty area: 40.32m / 68m wide, 16.5m / 105m deep
// Six-yard box: 18.32m / 68m wide,  5.5m / 105m deep
export const OPP_PENALTY_AREA = { xMin: 20.35, xMax: 79.65, yMin: 84.3, yMax: 100 };
export const OPP_SIX_YARD_BOX = { xMin: 36.55, xMax: 63.45, yMin: 94.8, yMax: 100 };
export const OWN_PENALTY_AREA = { xMin: 20.35, xMax: 79.65, yMin: 0, yMax: 15.7 };
export const OWN_SIX_YARD_BOX = { xMin: 36.55, xMax: 63.45, yMin: 0, yMax: 5.2 };

function inBox(p: Point, b: { xMin: number; xMax: number; yMin: number; yMax: number }): boolean {
  return p.x >= b.xMin && p.x <= b.xMax && p.y >= b.yMin && p.y <= b.yMax;
}

export function inOpponentPenaltyArea(p: Point): boolean {
  return inBox(p, OPP_PENALTY_AREA);
}
export function inOpponentSixYardBox(p: Point): boolean {
  return inBox(p, OPP_SIX_YARD_BOX);
}
export function inOwnPenaltyArea(p: Point): boolean {
  return inBox(p, OWN_PENALTY_AREA);
}
export function inOwnSixYardBox(p: Point): boolean {
  return inBox(p, OWN_SIX_YARD_BOX);
}

export function enteredPenaltyArea(from: Point, to: Point): boolean {
  return !inOpponentPenaltyArea(from) && inOpponentPenaltyArea(to);
}
export function enteredOwnPenaltyArea(from: Point, to: Point): boolean {
  return !inOwnPenaltyArea(from) && inOwnPenaltyArea(to);
}

// -- Distance / angle to goal (implementations added by the Analytics phase)
// Declared here so consumers import them from a stable location.

export function distanceToOpponentGoal(p: Point): number {
  return distance(p, OPP_GOAL);
}
export function distanceToOwnGoal(p: Point): number {
  return distance(p, OWN_GOAL);
}

// -- Reserved surface for future geometry ----------------------------------
// The following concepts belong here; leaving intentional TODO markers so
// analytics never re-implements them locally:
//
//   getGoalAngle(p)               – angle subtended by opponent goal mouth
//   inZone14(p)                   – central attacking zone in front of PA
//   inHalfSpace(p) / inChannel(p) – 5-lane / half-space classifiers
//   inCentralCorridor(p)          – vertical central lane
//   inPenaltyArc(p)               – D-arc outside the PA
//   TacticalGridLayout            – 5x4 / 6x3 tactical grids as PitchLayouts

// -- Layout builder for future custom zones --------------------------------
// Encourages new football zones to arrive as pluggable layouts, not one-off
// helpers scattered across analytics.
export function buildRectLayout<Z extends string>(
  id: string,
  label: string,
  rects: Array<{ zone: Z; xMin: number; xMax: number; yMin: number; yMax: number }>,
  fallback: Z,
): PitchLayout<Z> {
  const zones = Array.from(new Set(rects.map((r) => r.zone))) as Z[];
  return {
    id,
    label,
    zones,
    classify: (p) => {
      for (const r of rects) {
        if (p.x >= r.xMin && p.x <= r.xMax && p.y >= r.yMin && p.y <= r.yMax) {
          return r.zone;
        }
      }
      return fallback;
    },
  };
}
