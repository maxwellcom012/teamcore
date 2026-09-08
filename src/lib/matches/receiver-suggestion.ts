// Receiver suggestion for pass-family tagging (pure logic, Phase 7.7).
//
// The analyst drags from the passer to where the ball arrived. This module reads
// that ARRIVAL POINT and offers the closest teammates as receiver candidates so
// the receiver can be confirmed with one tap instead of a modal.
//
// Honesty rules:
//   * a receiver is NEVER written silently — the caller always shows what was
//     suggested, and the analyst can change it;
//   * suggestions come from formation reference positions, which are an
//     approximation of where a player stands, so anything not clearly closest is
//     reported as `uncertain`;
//   * when nothing is plausibly near the arrival point, no suggestion is made.
//
// Coordinates are the historical event space: x 0 = own goal line → 100 =
// opponent goal line, y 0 = top → 100 = bottom. Formation slots use the same
// space, so no projection happens here.

export interface ReceiverCandidateInput {
  playerId: string;
  /** Reference position of the player, in the 0-100 event space. */
  x: number;
  y: number;
}

export interface ReceiverCandidate extends ReceiverCandidateInput {
  distance: number;
}

export type ReceiverSuggestionConfidence = "confident" | "uncertain";

export interface ReceiverSuggestion {
  playerId: string;
  distance: number;
  confidence: ReceiverSuggestionConfidence;
  /** Nearest candidates (closest first), for a one-tap confirmation row. */
  candidates: ReceiverCandidate[];
}

/** Beyond this distance from the arrival point nobody is proposed. */
export const RECEIVER_MAX_DISTANCE = 26;
/** Inside this distance a candidate can be proposed as confident. */
export const RECEIVER_CONFIDENT_DISTANCE = 14;
/** The nearest candidate must beat the runner-up by this margin to be confident. */
export const RECEIVER_CONFIDENT_MARGIN = 8;

export function receiverCandidatesNear(
  arrival: { x: number; y: number },
  candidates: readonly ReceiverCandidateInput[],
  limit = 3,
): ReceiverCandidate[] {
  return candidates
    .map((c) => ({
      ...c,
      distance: Math.hypot(c.x - arrival.x, c.y - arrival.y),
    }))
    .filter((c) => c.distance <= RECEIVER_MAX_DISTANCE)
    .sort((a, b) => a.distance - b.distance || a.playerId.localeCompare(b.playerId))
    .slice(0, Math.max(1, limit));
}

export function suggestReceiver(
  arrival: { x: number | null | undefined; y: number | null | undefined },
  candidates: readonly ReceiverCandidateInput[],
  options: { excludePlayerId?: string | null } = {},
): ReceiverSuggestion | null {
  if (arrival.x == null || arrival.y == null) return null;
  const pool = candidates.filter((c) => c.playerId !== options.excludePlayerId);
  const near = receiverCandidatesNear({ x: arrival.x, y: arrival.y }, pool);
  const best = near[0];
  if (!best) return null;
  const runnerUp = near[1];
  const confident =
    best.distance <= RECEIVER_CONFIDENT_DISTANCE &&
    (runnerUp == null || runnerUp.distance - best.distance >= RECEIVER_CONFIDENT_MARGIN);
  return {
    playerId: best.playerId,
    distance: best.distance,
    confidence: confident ? "confident" : "uncertain",
    candidates: near,
  };
}
