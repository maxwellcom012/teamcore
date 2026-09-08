// Mutually exclusive sequence outcome, by strict priority.
//
// Honesty rules enforced here:
//   * a final-third entry is NOT a successful attack;
//   * a box entry is NOT a chance;
//   * a shot is only a goal when the shot result really is a goal.

import { isNegativeEndReason } from "./sequence-semantics";
import type { SequenceEndReason, SequenceMetrics, SequenceOutcome } from "./sequence-types";

export function calculateSequenceOutcome(
  metrics: SequenceMetrics,
  endReason: SequenceEndReason,
): SequenceOutcome {
  if (metrics.goals > 0) return "goal";
  if (metrics.shotsOnTarget > 0) return "shot_on_target";
  if (metrics.shots > 0) return "shot";
  if (metrics.boxEntry === true) return "box_entry";
  if (metrics.finalThirdEntry === true) return "final_third_entry";
  if ((metrics.thirdsEntered ?? 0) > 0 || metrics.progressiveActions > 0) return "progression";

  if (isNegativeEndReason(endReason)) {
    switch (endReason) {
      case "turnover_lost":
        return "turnover";
      case "unsuccessful_action":
        return "unsuccessful_final_action";
      case "offside":
        return "offside";
      case "foul_committed":
        return "foul";
      default:
        return "turnover";
    }
  }

  // Possession that simply ran into a restart, an ambiguous transition or the
  // end of the period was retained, not lost.
  if (
    endReason === "restart_by_us" ||
    endReason === "ambiguous_transition" ||
    endReason === "possession_gap" ||
    endReason === "period_end"
  ) {
    return "retained";
  }
  return "stopped";
}
