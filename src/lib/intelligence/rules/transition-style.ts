// Transition Style — classifies how the team behaves right after regains
// and turnovers.

import { registerIntelligence } from "../core/intelligence-registry";
import { distanceConfidence, fmtPct, readValue, toPct100 } from "./_utils";

const EVIDENCE = [
  "fast_transition_pct",
  "slow_transition_pct",
  "counter_attack_frequency",
  "transition_directness",
];

registerIntelligence({
  id: "transition_style",
  title: "Transition Style",
  description: "Classifies the team's behaviour immediately after ball recovery.",
  requires: EVIDENCE,
  evaluate: (ctx) => {
    const fast = readValue(ctx, "fast_transition_pct");
    const slow = readValue(ctx, "slow_transition_pct");
    const counter = readValue(ctx, "counter_attack_frequency");
    const direct = readValue(ctx, "transition_directness");
    if (fast == null && slow == null && counter == null) return null;

    const cFast = fast != null ? distanceConfidence(fast, 0.5, "above") : 0;
    const cSlow = slow != null ? distanceConfidence(slow, 0.5, "above") : 0;

    let title = "Balanced Transitions";
    let summary = "Chooses between fast breaks and slow re-organisation depending on the moment.";
    let confidence = 40;

    if (cFast > cSlow && cFast > 0.2) {
      title = "Fast Transition Team";
      summary = "Attacks vertically at high speed after regaining the ball.";
      confidence = toPct100(cFast);
    } else if (cSlow > cFast && cSlow > 0.2) {
      title = "Controlled Transitions";
      summary = "Slows the game down after regains and reorganises before attacking.";
      confidence = toPct100(cSlow);
    }

    const details: string[] = [];
    if (fast != null) details.push(`Fast transition share: ${fmtPct(fast)}.`);
    if (slow != null) details.push(`Slow transition share: ${fmtPct(slow)}.`);
    if (counter != null) details.push(`Counter-attack frequency: ${counter.toFixed(2)}.`);
    if (direct != null) details.push(`Transition directness: ${direct.toFixed(2)}.`);

    return {
      id: "transition_style",
      title,
      category: "style",
      confidence,
      summary,
      details,
      evidence: EVIDENCE,
      meta: { cFast, cSlow },
    };
  },
});
