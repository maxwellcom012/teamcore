// Attacking-direction normalization for the Visualization Center.
//
// Events are tagged on the raw video canvas, so our team attacks toward
// x = 100 in the first half and toward x = 0 after the sides swap. Every map
// assumes one convention ("we always attack to the right"), so the second
// half (and the second period of extra time) is mirrored here, at the
// presentation boundary only — the stored event model never changes.

import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

const FLIPPED_PERIODS = new Set(["second_half", "extra_time_second"]);

function mirror(v: number | null | undefined): number | null | undefined {
  return v == null ? v : 100 - v;
}

export function orientEvent(e: OverlayEvent): OverlayEvent {
  if (!e.period || !FLIPPED_PERIODS.has(e.period)) return e;
  return {
    ...e,
    x_start: mirror(e.x_start),
    y_start: mirror(e.y_start),
    x_end: mirror(e.x_end),
    y_end: mirror(e.y_end),
  };
}

/** Same events, all in the "attacking to the right" frame. */
export function orientEvents(events: readonly OverlayEvent[]): OverlayEvent[] {
  return events.map(orientEvent);
}
