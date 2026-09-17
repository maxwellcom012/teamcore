import { isPassEvent } from "./action-taxonomy";
import { isFailureOutcome, isSuccessOutcome } from "./outcome-classification";
import { isSetPieceDelivery } from "./receiver-requirement";

/**
 * Actions that hand the ball to a named teammate: open-play passes and the
 * restarts our team plays (free kick, corner, throw-in, goal kick).
 */
function isDeliveryEvent(eventType: string): boolean {
  return isPassEvent({ event_type: eventType, outcome: null }) || isSetPieceDelivery(eventType);
}

export interface SequenceContinuationSeed {
  playerId?: string | null;
  xStart?: number | null;
  yStart?: number | null;
  videoStartMs?: number | null;
}

/** Carrying the ball (running with it) — the same player keeps possession. */
export const CARRY_EVENT_TYPES = ["dribble"] as const;
const CARRY_SET = new Set<string>(CARRY_EVENT_TYPES);

export function isCarryEvent(eventType: string): boolean {
  return CARRY_SET.has(eventType);
}

/** Passing actions need a confirmed receiver while they are part of a guided chain. */
export function needsSequenceReceiver(eventType: string, sequenceMode: boolean): boolean {
  return sequenceMode && isPassEvent({ event_type: eventType, outcome: null });
}

/**
 * A successful pass-family action hands the ball to its confirmed receiver, and
 * a successful carry keeps it at the same player's feet — both continue the
 * guided chain. Anything else (failure, shot, loss) ends it.
 */
export function continuesSequence(
  eventType: string,
  outcome: string | null | undefined,
  receiverId: string | null | undefined,
): boolean {
  // A carry keeps the same player on the ball unless it was explicitly tagged
  // as lost/unsuccessful. This also keeps configured neutral carry outcomes in
  // the open chain instead of closing it merely because they are not pass-style
  // "successful" values.
  if (isCarryEvent(eventType)) {
    return !isFailureOutcome({ event_type: eventType, outcome: outcome ?? null });
  }
  const succeeded = isSuccessOutcome({ event_type: eventType, outcome: outcome ?? null });
  if (!succeeded) return false;
  return !!receiverId && isPassEvent({ event_type: eventType, outcome: null });
}

/**
 * Who holds the ball for the NEXT action of the chain: the tagged receiver
 * after a pass, the same player after a carry, nobody when the chain ends.
 */
export function nextBallCarrier(
  eventType: string,
  outcome: string | null | undefined,
  playerId: string | null | undefined,
  receiverId: string | null | undefined,
): string | null {
  if (!continuesSequence(eventType, outcome, receiverId)) return null;
  return (isCarryEvent(eventType) ? playerId : receiverId) ?? null;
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
