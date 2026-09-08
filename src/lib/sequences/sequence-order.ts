// Sequence order quality — Phase 7.6.
//
// The engine has ONE authoritative ordering priority (see sequence-ordering.ts):
//
//   video_start_ms → clock_ms → minute/second → tagged_at → created_at → id
//
// This module never reorders anything and never invents a timestamp. It only
// states, per sequence, WHICH of those signals actually carried the order, and
// warns when the chronology cannot honestly be claimed.
//
//   video         — reliable video timestamps determine the order
//   clock         — a second-level match clock meaningfully separates events
//   clock_coarse  — a clock exists but many events share the same value
//   tag_order     — chronology cannot be established; insertion order is used
//
// `tag_order` is NEVER presented as match time.

import type { SequenceInputEvent } from "./sequence-types";

export type SequenceOrderConfidence = "video" | "clock" | "clock_coarse" | "tag_order";

export interface SequenceOrderReport {
  confidence: SequenceOrderConfidence;
  totalEvents: number;
  eventsWithVideo: number;
  eventsWithClockMs: number;
  eventsWithClock: number;
  /** Distinct timestamp slots on the strongest available clock signal. */
  distinctTimeSlots: number;
  /** How many events sit in the single most crowded timestamp slot. */
  largestSharedSlot: number;
  /** True when only some events carry video timing. */
  videoTimingIncomplete: boolean;
  /** True when the tagged clock jumps abnormally inside one sequence. */
  suspiciousTimingBoundary: boolean;
  warnings: string[];
}

export const ORDER_CONFIDENCE_LABEL: Record<SequenceOrderConfidence, string> = {
  video: "Video order",
  clock: "Clock order",
  clock_coarse: "Coarse clock",
  tag_order: "Tag order",
};

export const ORDER_CONFIDENCE_HELP: Record<SequenceOrderConfidence, string> = {
  video: "Every event here carries a video timestamp, so the order is exact.",
  clock: "Ordered by the tagged match clock, which separates these events second by second.",
  clock_coarse:
    "A clock exists, but several events share the same value — the order is only approximately chronological.",
  tag_order:
    "No usable clock difference between these events, so they appear in the order they were tagged. This is not match time.",
};

/** Largest plausible clock jump (seconds) inside one own possession. */
export const SUSPICIOUS_CLOCK_GAP_SECONDS = 120;

const finite = (v: number | null | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v);

const clockSeconds = (e: SequenceInputEvent) => (e.minute ?? 0) * 60 + (e.second ?? 0);

function slots(values: readonly (number | string)[]): { distinct: number; largest: number } {
  const counts = new Map<number | string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let largest = 0;
  for (const n of counts.values()) if (n > largest) largest = n;
  return { distinct: counts.size, largest };
}

export function resolveSequenceOrder(
  events: readonly SequenceInputEvent[],
): SequenceOrderReport {
  const total = events.length;
  const withVideo = events.filter((e) => finite(e.video_start_ms)).length;
  const withClockMs = events.filter((e) => finite(e.clock_ms)).length;
  const withClock = events.filter((e) => e.minute != null).length;

  if (total === 0) {
    return {
      confidence: "tag_order",
      totalEvents: 0,
      eventsWithVideo: 0,
      eventsWithClockMs: 0,
      eventsWithClock: 0,
      distinctTimeSlots: 0,
      largestSharedSlot: 0,
      videoTimingIncomplete: false,
      suspiciousTimingBoundary: false,
      warnings: [],
    };
  }

  const videoTimingIncomplete = withVideo > 0 && withVideo < total;

  // Strongest available clock signal, in priority order.
  const useVideo = withVideo === total;
  const useClockMs = !useVideo && withClockMs === total;
  const values: number[] = useVideo
    ? events.map((e) => e.video_start_ms as number)
    : useClockMs
      ? events.map((e) => e.clock_ms as number)
      : events.map((e) => clockSeconds(e));

  const { distinct, largest } = slots(values);

  let confidence: SequenceOrderConfidence;
  if (useVideo && (total === 1 || distinct > 1)) confidence = "video";
  else if (distinct === total) confidence = "clock";
  else if (distinct > 1 && distinct >= Math.max(2, Math.ceil(total * 0.6))) confidence = "clock";
  else if (distinct > 1) confidence = "clock_coarse";
  else confidence = total === 1 ? "clock" : "tag_order";

  if (confidence !== "video" && withClock === 0) confidence = "tag_order";

  // Suspicious boundary: an abnormal clock jump, or more than one period.
  const seconds = events.map(clockSeconds).sort((a, b) => a - b);
  let biggestGap = 0;
  for (let i = 1; i < seconds.length; i++) {
    biggestGap = Math.max(biggestGap, seconds[i]! - seconds[i - 1]!);
  }
  const periods = new Set(events.map((e) => e.period));
  const suspiciousTimingBoundary =
    periods.size > 1 || biggestGap > SUSPICIOUS_CLOCK_GAP_SECONDS;

  const warnings: string[] = [];
  if (largest >= 3 && confidence !== "video") {
    warnings.push(`${largest} events share the same tagged clock value.`);
  }
  if (confidence === "tag_order") {
    warnings.push("Order relies on tagging order, not on match time.");
  }
  if (videoTimingIncomplete) {
    warnings.push(`Video timing is incomplete (${withVideo} of ${total} events).`);
  }
  if (suspiciousTimingBoundary) {
    warnings.push("The tagged clock jumps unusually inside this sequence.");
  }

  return {
    confidence,
    totalEvents: total,
    eventsWithVideo: withVideo,
    eventsWithClockMs: withClockMs,
    eventsWithClock: withClock,
    distinctTimeSlots: distinct,
    largestSharedSlot: largest,
    videoTimingIncomplete,
    suspiciousTimingBoundary,
    warnings,
  };
}

/** Tempo / fast-attack verdicts are only allowed on these order qualities. */
export function orderSupportsTiming(confidence: SequenceOrderConfidence): boolean {
  return confidence === "video" || confidence === "clock";
}
