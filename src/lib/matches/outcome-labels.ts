// Human labels for stored result values. Configured labels (Match Analysis
// settings) win; the built-in wording below stays as the fallback so historic
// data and unconfigured events still read correctly.
// Display only — stored values are unchanged, so statistics engines are unaffected.

import { EVENT_DEF_MAP } from "./event-schema";
import { classifyOutcome } from "./outcome-classification";

const SHOT_TYPES = new Set(["shot", "goal", "penalty", "own_goal"]);

export function outcomeLabel(eventType: string, outcome: string): string {
  const configured = EVENT_DEF_MAP[eventType]?.outcomeLabels?.[outcome];
  if (configured) return configured;

  if (SHOT_TYPES.has(eventType)) {
    // Shot results are never guessed: the canonical classification decides.
    // `own_goal` is a scored shot against us; a bare `goal` event is a goal.
    if (eventType === "own_goal") return "Own goal";
    const c = classifyOutcome(eventType, outcome);
    if (c.countsAsGoal || eventType === "goal") return "Goal";
    if (c.countsAsBlocked) return "Blocked";
    if (outcome === "saved") return "Saved";
    if (c.countsAsOnTarget) return "On target";
    if (outcome === "post") return "Hit post";
    if (outcome === "wide") return "Off target";
    if (c.countsAsFailure) return "Off target";
    if (!c.known) return "Result not recorded";
    return outcome.replace(/_/g, " ").replace(/^\w/, (ch) => ch.toUpperCase());
  }
  if (outcome === "successful") return "Successful";
  if (outcome === "unsuccessful") return "Unsuccessful";
  if (outcome === "neutral") return "Neutral";
  // Custom value with no configured label: humanise the key.
  return outcome.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
