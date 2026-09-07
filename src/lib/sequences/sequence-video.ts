// Sequence video window — built ONLY from the authoritative per-event video
// timestamps already stored by the tagging workspace. No second timing system,
// no interpolation, no fabricated clips.

import type {
  SequenceInputEvent,
  SequenceVideoWindow,
} from "./sequence-types";

const validMs = (v: number | null | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;

export function resolveSequenceVideoWindow(
  events: readonly SequenceInputEvent[],
): SequenceVideoWindow {
  const starts: number[] = [];
  const ends: number[] = [];
  const sourceIds = new Set<string>();
  let timed = 0;

  for (const e of events) {
    if (validMs(e.video_start_ms)) {
      starts.push(e.video_start_ms);
      timed++;
      if (validMs(e.video_end_ms)) ends.push(e.video_end_ms);
      else ends.push(e.video_start_ms);
      if (e.video_source_id) sourceIds.add(e.video_source_id);
    }
  }

  if (timed === 0) {
    return {
      status: "unavailable",
      startMs: null,
      endMs: null,
      sourceIds: [],
      eventsWithTiming: 0,
      totalEvents: events.length,
    };
  }

  return {
    status: timed === events.length ? "available" : "incomplete",
    startMs: Math.min(...starts),
    endMs: Math.max(...ends),
    sourceIds: [...sourceIds],
    eventsWithTiming: timed,
    totalEvents: events.length,
  };
}
