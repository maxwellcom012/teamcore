// Possession continuity — Phase 7.10.
//
// The reconstruction state machine used to keep a possession open forever as
// long as every tagged action succeeded. Two actions tagged minutes (or days)
// apart therefore fused into one meaningless "sequence".
//
// This module decides, from PERSISTED timing only, whether two consecutive own
// actions can plausibly belong to the same possession. It never invents a
// timestamp: when the timing signal is too coarse to prove a gap, it reports
// "cannot tell" and the caller keeps the current behaviour.

import type { SequenceInputEvent } from "./sequence-types";

/** Longest plausible pause between two actions of one possession (seconds). */
export const POSSESSION_GAP_SECONDS = 20;

const finite = (v: number | null | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v);

export interface ContinuityVerdict {
  /** true only when a trustworthy clock proves the gap. */
  broken: boolean;
  gapSeconds: number | null;
  /** Which signal produced the gap, for honest reporting. */
  source: "video" | "clock_ms" | "none";
}

/**
 * Gap between the end of `prev` and the start of `next`, measured on the
 * strongest signal BOTH events carry. minute/second is deliberately excluded:
 * most historical rows share one coarse slot, so it cannot prove a pause.
 */
export function possessionGap(
  prev: SequenceInputEvent,
  next: SequenceInputEvent,
  thresholdSeconds = POSSESSION_GAP_SECONDS,
): ContinuityVerdict {
  const prevVideoEnd = finite(prev.video_end_ms)
    ? prev.video_end_ms
    : finite(prev.video_start_ms)
      ? prev.video_start_ms
      : null;
  if (prevVideoEnd != null && finite(next.video_start_ms)) {
    const gap = (next.video_start_ms - prevVideoEnd) / 1000;
    return { broken: gap > thresholdSeconds, gapSeconds: gap, source: "video" };
  }
  if (finite(prev.clock_ms) && finite(next.clock_ms)) {
    const gap = (next.clock_ms - prev.clock_ms) / 1000;
    return { broken: gap > thresholdSeconds, gapSeconds: gap, source: "clock_ms" };
  }
  return { broken: false, gapSeconds: null, source: "none" };
}

/**
 * Receiver continuity: a tagged receiver says who should touch the ball next.
 * A different player is only treated as a NEW possession when the timing also
 * shows a gap — the receiver alone never breaks a sequence, because a third-man
 * combination or an untagged touch is perfectly normal.
 */
export function receiverBreaksContinuity(
  prev: SequenceInputEvent,
  next: SequenceInputEvent,
  gap: ContinuityVerdict,
): boolean {
  const receiver = prev.related_player_id;
  if (!receiver || !next.player_id) return false;
  if (next.player_id === receiver) return false;
  if (gap.gapSeconds == null) return false;
  // Half the normal threshold: a mismatch plus a visible pause.
  return gap.gapSeconds > POSSESSION_GAP_SECONDS / 2;
}
