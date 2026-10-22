// Presentation helpers for the Player Analysis event maps. Pure formatting —
// no filtering, no statistics.

import {
  isGoalEvent,
  isShotBlocked,
  isShotOnTarget,
  isShotOutcomeKnown,
  isSuccessOutcome,
  isFailureOutcome,
} from "@/lib/matches/outcome-classification";
import { isPassEvent } from "@/lib/player-analysis";
import type { AnalysisEvent } from "@/lib/player-analysis";
import { SHOT_TONE } from "@/components/analysis/shot-glyph";

/** Stroke/fill token for one event, driven by its recorded meaning. */
export function eventColor(e: AnalysisEvent): string {
  if (isGoalEvent(e)) return SHOT_TONE.goal;
  if (e.event_type === "shot" || e.event_type === "penalty") {
    if (isShotOnTarget(e)) return SHOT_TONE.on_target;
    if (isShotBlocked(e)) return SHOT_TONE.blocked;
    if (!isShotOutcomeKnown(e)) return SHOT_TONE.unknown;
    return SHOT_TONE.off_target;
  }
  if (isSuccessOutcome(e)) return "var(--chart-1)";
  if (isFailureOutcome(e)) return "var(--destructive)";
  return "var(--muted-foreground)";
}

export function outcomeLabel(e: AnalysisEvent): string {
  if (isGoalEvent(e)) return "Goal";
  if (e.event_type === "shot" || e.event_type === "penalty") {
    if (isShotOnTarget(e)) return "On target";
    if (isShotBlocked(e)) return "Blocked";
    if (!isShotOutcomeKnown(e)) return "Result not recorded";
    return "Off target";
  }
  if (!e.outcome || e.outcome === "neutral") return "Neutral";
  return e.outcome.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export function eventTypeLabel(e: AnalysisEvent): string {
  if (isPassEvent(e)) {
    switch (e.event_type) {
      case "pass_key":
        return "Key pass";
      case "through_ball":
        return "Through ball";
      case "long_ball":
        return "Long ball";
      case "cross":
        return "Cross";
      default:
        return "Pass";
    }
  }
  return e.event_type.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export function minuteLabel(e: AnalysisEvent): string {
  const s = e.second ?? 0;
  return `${e.minute}'${s ? `${String(s).padStart(2, "0")}"` : ""}`;
}

/** Half label from the canonical stored period. */
export function periodLabel(period: string | null | undefined): string {
  switch (period) {
    case "first_half":
      return "1st half";
    case "second_half":
      return "2nd half";
    case "extra_time_first":
      return "ET 1";
    case "extra_time_second":
      return "ET 2";
    default:
      return period ? period.replace(/_/g, " ") : "—";
  }
}
