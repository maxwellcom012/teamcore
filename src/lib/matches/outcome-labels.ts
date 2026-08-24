// Human labels for stored result values. Configured labels (Match Analysis
// settings) win; the built-in wording below stays as the fallback so historic
// data and unconfigured events still read correctly.
// Display only — stored values are unchanged, so statistics engines are unaffected.

import { EVENT_DEF_MAP } from "./event-schema";

const SHOT_TYPES = new Set(["shot", "goal", "penalty", "own_goal"]);

export function outcomeLabel(eventType: string, outcome: string): string {
  const configured = EVENT_DEF_MAP[eventType]?.outcomeLabels?.[outcome];
  if (configured) return configured;

  if (SHOT_TYPES.has(eventType)) {
    if (outcome === "successful") return "On target";
    if (outcome === "unsuccessful") return "Off target";
    return "Blocked";
  }
  if (outcome === "successful") return "Successful";
  if (outcome === "unsuccessful") return "Unsuccessful";
  if (outcome === "neutral") return "Neutral";
  // Custom value with no configured label: humanise the key.
  return outcome.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
