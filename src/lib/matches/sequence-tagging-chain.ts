import { isPassEvent } from "./action-taxonomy";
import { isSuccessOutcome } from "./outcome-classification";

export interface SequenceContinuationSeed {
  playerId?: string | null;
  xStart?: number | null;
  yStart?: number | null;
  videoStartMs?: number | null;
}

/** Passing actions need a confirmed receiver while they are part of a guided chain. */
export function needsSequenceReceiver(eventType: string, sequenceMode: boolean): boolean {
  return sequenceMode && isPassEvent({ event_type: eventType, outcome: null });
}

/** A successful pass-family action can hand the ball to its confirmed receiver. */
export function continuesSequence(
  eventType: string,
  outcome: string | null | undefined,
  receiverId: string | null | undefined,
): boolean {
  return (
    !!receiverId &&
    isPassEvent({ event_type: eventType, outcome: null }) &&
    isSuccessOutcome({ event_type: eventType, outcome: outcome ?? null })
  );
}

/** Keep the shared receive/start boundary when the analyst changes action type. */
export function preserveSequenceStart(seed: SequenceContinuationSeed | null) {
  if (!seed) return {};
  return {
    playerId: seed.playerId ?? null,
    xStart: seed.xStart ?? null,
    yStart: seed.yStart ?? null,
    videoStartMs: seed.videoStartMs ?? null,
    videoEndMs: null,
  };
}