// Match segments — decoupled from real-match periods so the engine works
// equally well for training matches, partial video analysis, and any other
// bounded chunk of play with its own attacking direction.
//
// A segment is any interval during which our team's attacking direction is
// constant. Real matches map periods to segments; friendlies/clips just
// declare one or more segments directly.

import type { AttackingDirection } from "./direction";

export type SegmentId = string;

export interface MatchSegment {
  id: SegmentId;
  direction: AttackingDirection;
  // Optional human label (e.g. "First Half", "Clip 3"). Not used by the engine.
  label?: string;
}

export interface SegmentedOrientation {
  segments: Record<SegmentId, MatchSegment>;
}

export function getSegmentDirection(
  orientation: SegmentedOrientation,
  segmentId: SegmentId,
): AttackingDirection {
  const seg = orientation.segments[segmentId];
  if (!seg) {
    throw new Error(`Unknown match segment: ${segmentId}`);
  }
  return seg.direction;
}

// -- Real-match period adapter ---------------------------------------------
// Standard football periods map 1:1 to segments so existing match schemas
// (first_half / second_half / extra_time_* / penalties) can continue to
// drive orientation without touching the engine core.

export type MatchPeriod =
  | "first_half"
  | "second_half"
  | "extra_time_first"
  | "extra_time_second"
  | "penalties";

export interface PeriodOrientationConfig {
  firstHalf: AttackingDirection;
  secondHalf: AttackingDirection;
  extraTimeFirst?: AttackingDirection;
  extraTimeSecond?: AttackingDirection;
}

export function segmentsFromPeriods(cfg: PeriodOrientationConfig): SegmentedOrientation {
  return {
    segments: {
      first_half: { id: "first_half", direction: cfg.firstHalf, label: "First Half" },
      second_half: { id: "second_half", direction: cfg.secondHalf, label: "Second Half" },
      extra_time_first: {
        id: "extra_time_first",
        direction: cfg.extraTimeFirst ?? cfg.firstHalf,
        label: "ET First",
      },
      extra_time_second: {
        id: "extra_time_second",
        direction: cfg.extraTimeSecond ?? cfg.secondHalf,
        label: "ET Second",
      },
      // Penalties have no meaningful attacking direction; fall back to 2nd half.
      penalties: { id: "penalties", direction: cfg.secondHalf, label: "Penalties" },
    },
  };
}

export function getPeriodDirection(
  cfg: PeriodOrientationConfig,
  period: MatchPeriod,
): AttackingDirection {
  return getSegmentDirection(segmentsFromPeriods(cfg), period);
}
