// Rule-based, transparent sequence classification.
//
// Nothing is ever forced: a sequence that satisfies no rule is `unclassified`.
// Tempo-based labels (Fast Attack) are withheld unless per-event timing is
// reliable, because most historical matches have coarse clocks.

import type {
  MatchSequence,
  SequenceMetrics,
  SequenceStartReason,
  SequenceType,
} from "./sequence-types";

const REGAIN_REASONS: SequenceStartReason[] = ["turnover_won", "interception", "tackle_won"];
const GK_REASONS: SequenceStartReason[] = ["goal_kick", "save", "claim"];
const RESTART_REASONS: SequenceStartReason[] = ["throw_in", "corner_won", "foul_won", "goal_kick"];

/** Own on-ball actions allowed before a final-third arrival is "direct". */
export const DIRECT_ATTACK_MAX_ACTIONS = 3;
export const LONG_POSSESSION_MIN_ACTIONS = 8;

export function classifySequence(params: {
  startReason: SequenceStartReason;
  metrics: SequenceMetrics;
}): SequenceType {
  const { startReason, metrics } = params;
  const isRegain = REGAIN_REASONS.includes(startReason);
  const isRestart = RESTART_REASONS.includes(startReason);
  const isGk = GK_REASONS.includes(startReason);
  const reachedFinalThird =
    metrics.finalThirdEntry === true || metrics.endThird === "attacking";

  if (metrics.startThird === "attacking") return "final_third_attack";

  if (
    reachedFinalThird &&
    metrics.startThird !== null &&
    metrics.onBallActions > 0 &&
    metrics.onBallActions <= DIRECT_ATTACK_MAX_ACTIONS
  ) {
    return "direct_attack";
  }

  if (isRegain && reachedFinalThird) return "regain_to_attack";
  if (isRegain && (metrics.thirdsEntered ?? 0) >= 1) return "transition_to_attack";

  if (metrics.startThird === "defensive" && metrics.onBallActions >= 2) {
    if (isGk) return "gk_build_up";
    if (isRestart) return "restart_build_up";
    // A chain of own actions out of our own third IS build-up, even when the
    // very first touch of the possession was never tagged (start unknown).
    // Such sequences stay flagged as partial by `startKnown`.
    if (isRegain || startReason === "unknown") return "build_up";
  }

  if (metrics.startThird === "middle" && (metrics.thirdsEntered ?? 0) >= 1) {
    return "midfield_progression";
  }

  if (metrics.onBallActions >= LONG_POSSESSION_MIN_ACTIONS) return "long_possession";

  return "unclassified";
}

/**
 * Fast-attack verdict. Returns null ("not enough timing data") whenever the
 * tagged clock cannot support a duration — never a guessed boolean.
 */
export function calculateFastAttack(metrics: SequenceMetrics): boolean | null {
  if (!metrics.timingReliable || metrics.durationSeconds == null) return null;
  const reached = metrics.finalThirdEntry === true || metrics.endThird === "attacking";
  return reached && metrics.durationSeconds <= 15;
}

export function isSequenceUnclassified(s: MatchSequence): boolean {
  return s.sequence_type === "unclassified";
}
