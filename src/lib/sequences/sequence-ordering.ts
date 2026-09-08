// Deterministic event ordering for sequence reconstruction.
//
// ONE authoritative priority (Phase 7.6):
//   period → video_start_ms → clock_ms → minute → second → tagged_at
//          → created_at → id
//
// A stronger signal is only used when BOTH events carry it, so mixed data
// degrades gracefully instead of interleaving two different time bases.
// Nothing is interpolated and no timestamp is invented.
// Sorting is done on a copy; the input array is never mutated.

import type { SequenceInputEvent } from "./sequence-types";

export const PERIOD_ORDER = [
  "pre_match",
  "first_half",
  "half_time",
  "second_half",
  "extra_time_first",
  "extra_time_second",
  "penalties",
  "full_time",
] as const;

export function periodRank(period: string): number {
  const i = PERIOD_ORDER.indexOf(period as (typeof PERIOD_ORDER)[number]);
  return i === -1 ? PERIOD_ORDER.length : i;
}

function ts(value: string | null | undefined): number {
  if (!value) return Number.POSITIVE_INFINITY;
  const n = Date.parse(value);
  return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
}

const finite = (v: number | null | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v);

export function compareSequenceEvents(a: SequenceInputEvent, b: SequenceInputEvent): number {
  const pa = periodRank(a.period);
  const pb = periodRank(b.period);
  if (pa !== pb) return pa - pb;
  // Video timing is authoritative when both events carry it.
  if (finite(a.video_start_ms) && finite(b.video_start_ms)) {
    if (a.video_start_ms !== b.video_start_ms) return a.video_start_ms - b.video_start_ms;
  } else if (finite(a.clock_ms) && finite(b.clock_ms)) {
    if (a.clock_ms !== b.clock_ms) return a.clock_ms - b.clock_ms;
  }
  const ma = a.minute ?? 0;
  const mb = b.minute ?? 0;
  if (ma !== mb) return ma - mb;
  const sa = a.second ?? 0;
  const sb = b.second ?? 0;
  if (sa !== sb) return sa - sb;
  const ta = ts(a.tagged_at);
  const tb = ts(b.tagged_at);
  if (ta !== tb) return ta < tb ? -1 : 1;
  const ca = ts(a.created_at);
  const cb = ts(b.created_at);
  if (ca !== cb) return ca < cb ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function orderSequenceEvents(
  events: readonly SequenceInputEvent[],
): SequenceInputEvent[] {
  // Duplicate rows (same id) are collapsed so an event can never be counted twice.
  const byId = new Map<string, SequenceInputEvent>();
  for (const e of events) {
    if (e.deleted_at) continue;
    if (!byId.has(e.id)) byId.set(e.id, e);
  }
  return [...byId.values()].sort(compareSequenceEvents);
}
