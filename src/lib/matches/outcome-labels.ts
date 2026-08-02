// Human labels for the stored outcome enum. Shot-family events read as
// On target / Off target (analyst language) while everything else keeps the
// generic successful / unsuccessful wording. Display only — the stored enum
// values are unchanged, so all statistics engines are unaffected.

const SHOT_TYPES = new Set(["shot", "goal", "penalty", "own_goal"]);

export function outcomeLabel(eventType: string, outcome: string): string {
  if (SHOT_TYPES.has(eventType)) {
    if (outcome === "successful") return "On target";
    if (outcome === "unsuccessful") return "Off target";
    return "Blocked";
  }
  if (outcome === "successful") return "Successful";
  if (outcome === "unsuccessful") return "Unsuccessful";
  return "Neutral";
}
